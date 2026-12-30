
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.realtime.manager import manager
from app.db.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.api.v1.endpoints.users import get_current_user
from app.events.producer import publish_ride_event
from app.services.driver_service import (
    set_driver_online,
    set_driver_offline,
    update_driver_location,
    find_nearby_drivers
)


router = APIRouter(prefix="/drivers", tags=["Drivers"])


class LocationRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class NearbyDriversRequest(LocationRequest):
    radius_km: float = Field(default=5, gt=0, le=50)


def require_driver(user: User):
    if user.role != UserRole.DRIVER:
        raise HTTPException(
            status_code=403,
            detail="Driver access required"
        )


@router.post("/online")
def go_online(
    data: LocationRequest,
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    try:
        set_driver_online(
            current_user.id,
            data.latitude,
            data.longitude
        )

        return {
            "message": "Driver is now online",
            "driver_id": current_user.id
        }

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Could not update driver availability"
        ) from exc


@router.post("/offline")
def go_offline(
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    try:
        set_driver_offline(current_user.id)

        return {"message": "Driver is now offline"}

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Could not update driver availability"
        ) from exc


@router.post("/location")
async def update_location(
    data: LocationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    try:
        update_driver_location(
            current_user.id,
            data.latitude,
            data.longitude
        )

        # Find the driver's currently assigned ride.
        active_ride = (
            db.query(Ride)
            .filter(
                Ride.driver_id == current_user.id,
                Ride.status == RideStatus.DRIVER_ASSIGNED
            )
            .first()
        )

        if active_ride:
            await manager.broadcast(
                active_ride.id,
                {
                    "event": "driver_location",
                    "ride_id": active_ride.id,
                    "driver_id": current_user.id,
                    "latitude": data.latitude,
                    "longitude": data.longitude
                }
            )

        return {
            "message": "Location updated",
            "latitude": data.latitude,
            "longitude": data.longitude
        }

    except ValueError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc)
        ) from exc

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Could not update driver location"
        ) from exc


@router.post("/nearby")
def nearby_drivers(
    data: NearbyDriversRequest,
    current_user: User = Depends(get_current_user)
):
    if current_user.role not in (
        UserRole.PASSENGER,
        UserRole.ADMIN
    ):
        raise HTTPException(
            status_code=403,
            detail="Passenger access required"
        )

    try:
        drivers = find_nearby_drivers(
            data.latitude,
            data.longitude,
            data.radius_km
        )

        return {
            "count": len(drivers),
            "drivers": drivers
        }

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Nearby driver search failed"
        ) from exc


@router.get("/requests")
def get_driver_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    # Show only unassigned rides matching this driver's vehicle.
    rides = (
        db.query(Ride)
        .filter(
            Ride.driver_id.is_(None),
            Ride.status.in_([
                RideStatus.REQUESTED,
                RideStatus.SEARCHING
            ]),
            Ride.vehicle_type == current_user.vehicle_type
        )
        .order_by(Ride.created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "count": len(rides),
        "requests": [
            {
                "id": ride.id,
                "pickup_address": ride.pickup_address,
                "destination_address": ride.destination_address,
                "vehicle_type": ride.vehicle_type,
                "distance_km": ride.distance_km,
                "estimated_duration_min": ride.estimated_duration_min,
                "estimated_fare": ride.estimated_fare,
                "status": ride.status.value
            }
            for ride in rides
        ]
    }


@router.post("/rides/{ride_id}/accept")
def accept_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    ride = (
        db.query(Ride)
        .filter(Ride.id == ride_id)
        .with_for_update()
        .first()
    )

    if not ride:
        raise HTTPException(
            status_code=404,
            detail="Ride not found"
        )

    if ride.status not in (
        RideStatus.REQUESTED,
        RideStatus.SEARCHING
    ):
        raise HTTPException(
            status_code=409,
            detail="This ride is no longer available"
        )

    # Verify driver vehicle compatibility.
    if current_user.vehicle_type != ride.vehicle_type:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Incompatible vehicle. "
                f"This ride requires {ride.vehicle_type}."
            )
        )

    ride.driver_id = current_user.id
    ride.status = RideStatus.DRIVER_ASSIGNED

    try:
        db.commit()
        db.refresh(ride)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Ride accepted successfully",
        "ride_id": ride.id,
        "driver_id": current_user.id,
        "vehicle_type": ride.vehicle_type,
        "status": ride.status.value
    }


@router.post("/rides/{ride_id}/complete")
async def complete_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    ride = (
        db.query(Ride)
        .filter(Ride.id == ride_id)
        .with_for_update()
        .first()
    )

    if not ride:
        raise HTTPException(
            status_code=404,
            detail="Ride not found"
        )

    if ride.driver_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="This ride is not assigned to you"
        )

    if ride.status != RideStatus.DRIVER_ASSIGNED:
        raise HTTPException(
            status_code=409,
            detail="Only an assigned ride can be completed"
        )

    ride.status = RideStatus.COMPLETED

    try:
        db.commit()
        db.refresh(ride)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not complete ride"
        ) from exc

    try:
        await publish_ride_event(
            event_type="ride_completed",
            ride_id=ride.id,
            passenger_id=ride.passenger_id
        )
    except Exception as exc:
        print(f"Kafka completion event failed: {exc}")

    await manager.broadcast(
        ride.id,
        {
            "event": "ride_completed",
            "ride_id": ride.id,
            "status": ride.status.value
        }
    )

    return {
        "message": "Ride completed successfully",
        "ride_id": ride.id,
        "status": ride.status
    }

