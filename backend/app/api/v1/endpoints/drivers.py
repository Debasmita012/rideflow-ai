
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.realtime.manager import manager
from app.db.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.api.v1.endpoints.users import get_current_user
from app.events.producer import publish_ride_event
from app.services.fare_service import calculate_distance
from app.services.driver_service import (
    set_driver_online,
    set_driver_offline,
    update_driver_location,
    find_nearby_drivers,
    is_driver_online,
    get_driver_location,
)
from app.services.matching_service import rank_compatible_drivers


router = APIRouter(prefix="/drivers", tags=["Drivers"])

MAX_PICKUP_RADIUS_KM = 15.0


class LocationRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class NearbyDriversRequest(LocationRequest):
    radius_km: float = Field(default=5, gt=0, le=50)


class RankedMatchRequest(NearbyDriversRequest):
    vehicle_type: str = Field(default="go")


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

        # Find the driver's currently assigned or in-progress ride.
        active_ride = (
            db.query(Ride)
            .filter(
                Ride.driver_id == current_user.id,
                Ride.status.in_([
                    RideStatus.DRIVER_ASSIGNED,
                    RideStatus.IN_PROGRESS
                ])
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
                    "longitude": data.longitude,
                    "status": active_ride.status.value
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


@router.get("/status")
def get_driver_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    try:
        online = is_driver_online(current_user.id)
        location = get_driver_location(current_user.id) if online else None
    except Exception:
        online = False
        location = None

    active_ride = (
        db.query(Ride)
        .filter(
            Ride.driver_id == current_user.id,
            Ride.status.in_([
                RideStatus.DRIVER_ASSIGNED,
                RideStatus.IN_PROGRESS
            ])
        )
        .order_by(Ride.created_at.desc())
        .first()
    )

    completed_count = (
        db.query(func.count(Ride.id))
        .filter(
            Ride.driver_id == current_user.id,
            Ride.status == RideStatus.COMPLETED
        )
        .scalar()
        or 0
    )

    total_earnings = (
        db.query(func.coalesce(func.sum(Ride.estimated_fare), 0))
        .filter(
            Ride.driver_id == current_user.id,
            Ride.status == RideStatus.COMPLETED
        )
        .scalar()
        or 0
    )

    return {
        "driver_id": current_user.id,
        "vehicle_type": current_user.vehicle_type,
        "is_online": online,
        "location": (
            {"latitude": location[0], "longitude": location[1]}
            if location
            else None
        ),
        "completed_trips": int(completed_count),
        "total_earnings": float(total_earnings),
        "active_ride": (
            {
                "id": active_ride.id,
                "passenger_id": active_ride.passenger_id,
                "pickup_address": active_ride.pickup_address,
                "destination_address": active_ride.destination_address,
                "pickup_latitude": active_ride.pickup_latitude,
                "pickup_longitude": active_ride.pickup_longitude,
                "destination_latitude": active_ride.destination_latitude,
                "destination_longitude": active_ride.destination_longitude,
                "vehicle_type": active_ride.vehicle_type,
                "distance_km": active_ride.distance_km,
                "estimated_duration_min": active_ride.estimated_duration_min,
                "estimated_fare": active_ride.estimated_fare,
                "status": active_ride.status.value,
                "created_at": active_ride.created_at,
            }
            if active_ride
            else None
        )
    }


@router.get("/rides")
def get_driver_rides(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    rides = (
        db.query(Ride)
        .filter(Ride.driver_id == current_user.id)
        .order_by(Ride.created_at.desc())
        .all()
    )

    completed_rides = [r for r in rides if r.status == RideStatus.COMPLETED]
    total_earnings = sum(float(r.estimated_fare) for r in completed_rides)

    return {
        "completed_trips": len(completed_rides),
        "total_earnings": round(total_earnings, 2),
        "rides": [
            {
                "id": ride.id,
                "passenger_id": ride.passenger_id,
                "pickup_address": ride.pickup_address,
                "destination_address": ride.destination_address,
                "pickup_latitude": ride.pickup_latitude,
                "pickup_longitude": ride.pickup_longitude,
                "destination_latitude": ride.destination_latitude,
                "destination_longitude": ride.destination_longitude,
                "vehicle_type": ride.vehicle_type,
                "distance_km": ride.distance_km,
                "estimated_duration_min": ride.estimated_duration_min,
                "estimated_fare": ride.estimated_fare,
                "status": ride.status.value,
                "created_at": ride.created_at,
            }
            for ride in rides
        ]
    }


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


@router.post("/ranked-matches")
def ranked_driver_matches(
    data: RankedMatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role not in (UserRole.PASSENGER, UserRole.ADMIN):
        raise HTTPException(
            status_code=403,
            detail="Passenger or admin access required"
        )

    try:
        matches = rank_compatible_drivers(
            db=db,
            pickup_latitude=data.latitude,
            pickup_longitude=data.longitude,
            vehicle_type=data.vehicle_type,
            radius_km=data.radius_km,
        )
        return {
            "count": len(matches),
            "strategy": "weighted_eta_availability_fairness",
            "drivers": matches,
        }
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Intelligent driver matching failed"
        ) from exc


@router.get("/requests")
def get_driver_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    try:
        driver_coords = get_driver_location(current_user.id)
    except Exception:
        driver_coords = None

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

    requests_list = []
    for ride in rides:
        distance_to_pickup = None
        if driver_coords is not None:
            distance_to_pickup = round(
                calculate_distance(
                    driver_coords[0],
                    driver_coords[1],
                    ride.pickup_latitude,
                    ride.pickup_longitude
                ),
                2
            )

        requests_list.append({
            "id": ride.id,
            "passenger_id": ride.passenger_id,
            "pickup_address": ride.pickup_address,
            "destination_address": ride.destination_address,
            "pickup_latitude": ride.pickup_latitude,
            "pickup_longitude": ride.pickup_longitude,
            "destination_latitude": ride.destination_latitude,
            "destination_longitude": ride.destination_longitude,
            "vehicle_type": ride.vehicle_type,
            "distance_km": ride.distance_km,
            "estimated_duration_min": ride.estimated_duration_min,
            "estimated_fare": ride.estimated_fare,
            "distance_to_pickup_km": distance_to_pickup,
            "status": ride.status.value,
            "created_at": ride.created_at,
        })

    return {
        "count": len(requests_list),
        "requests": requests_list
    }


@router.post("/rides/{ride_id}/accept")
async def accept_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    require_driver(current_user)

    # Require the driver to be online with an active heartbeat.
    try:
        online = is_driver_online(current_user.id)
        driver_coords = get_driver_location(current_user.id) if online else None
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail="Could not verify driver availability"
        ) from exc

    if not online:
        raise HTTPException(
            status_code=409,
            detail="You must be online to accept ride requests"
        )

    # Ensure driver does not already have an active trip.
    existing_active = (
        db.query(Ride)
        .filter(
            Ride.driver_id == current_user.id,
            Ride.status.in_([
                RideStatus.DRIVER_ASSIGNED,
                RideStatus.IN_PROGRESS
            ])
        )
        .first()
    )
    if existing_active:
        raise HTTPException(
            status_code=409,
            detail=f"You already have an active ride (#{existing_active.id})"
        )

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
    ) or ride.driver_id is not None:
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

    # Validate proximity to pickup when location is available.
    if driver_coords is not None:
        pickup_distance = calculate_distance(
            driver_coords[0],
            driver_coords[1],
            ride.pickup_latitude,
            ride.pickup_longitude
        )
        if pickup_distance > MAX_PICKUP_RADIUS_KM:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Pickup is {pickup_distance:.1f} km away "
                    f"(maximum allowed radius is {MAX_PICKUP_RADIUS_KM:.0f} km)"
                )
            )

    # Atomic conditional update so concurrent accepts cannot double-assign.
    updated_rows = (
        db.query(Ride)
        .filter(
            Ride.id == ride_id,
            Ride.driver_id.is_(None),
            Ride.status.in_([
                RideStatus.REQUESTED,
                RideStatus.SEARCHING
            ])
        )
        .update(
            {
                Ride.driver_id: current_user.id,
                Ride.status: RideStatus.DRIVER_ASSIGNED
            },
            synchronize_session=False
        )
    )

    if updated_rows == 0:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This ride has already been accepted by another driver"
        )

    try:
        db.commit()
        db.refresh(ride)
    except Exception:
        db.rollback()
        raise

    try:
        await publish_ride_event(
            event_type="ride_assigned",
            ride_id=ride.id,
            passenger_id=ride.passenger_id
        )
    except Exception as exc:
        print(f"Kafka assignment event failed: {exc}")

    broadcast_payload = {
        "event": "driver_assigned",
        "ride_id": ride.id,
        "driver_id": current_user.id,
        "driver_name": current_user.full_name,
        "vehicle_type": current_user.vehicle_type,
        "status": ride.status.value,
    }
    if driver_coords is not None:
        broadcast_payload["latitude"] = driver_coords[0]
        broadcast_payload["longitude"] = driver_coords[1]

    await manager.broadcast(ride.id, broadcast_payload)

    return {
        "message": "Ride accepted successfully",
        "ride_id": ride.id,
        "driver_id": current_user.id,
        "driver_name": current_user.full_name,
        "vehicle_type": ride.vehicle_type,
        "status": ride.status.value
    }


@router.post("/rides/{ride_id}/start")
async def start_ride(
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
            detail="Only an assigned ride can be started"
        )

    ride.status = RideStatus.IN_PROGRESS

    try:
        db.commit()
        db.refresh(ride)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not start ride"
        ) from exc

    try:
        await publish_ride_event(
            event_type="ride_started",
            ride_id=ride.id,
            passenger_id=ride.passenger_id
        )
    except Exception as exc:
        print(f"Kafka start event failed: {exc}")

    await manager.broadcast(
        ride.id,
        {
            "event": "ride_started",
            "ride_id": ride.id,
            "driver_id": current_user.id,
            "status": ride.status.value
        }
    )

    return {
        "message": "Trip started successfully",
        "ride_id": ride.id,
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

    if ride.status != RideStatus.IN_PROGRESS:
        raise HTTPException(
            status_code=409,
            detail="Only an in-progress trip can be completed"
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
        "status": ride.status.value
    }

