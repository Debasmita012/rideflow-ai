
from math import ceil

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.schemas.ride import RideCreate, RideResponse, FareResponse
from app.events.producer import publish_ride_event
from app.realtime.manager import manager
from app.db.database import get_db
from app.models.ride import Ride, RideStatus
from app.models.user import User, UserRole
from app.services.fare_service import calculate_fare
from app.services.demand_service import predict_demand
from app.ai.predict_eta import predict_trip_duration
from app.api.v1.endpoints.users import get_current_user


router = APIRouter(prefix="/rides", tags=["Rides"])


def _serialize_ride(db: Session, ride: Ride) -> dict:
    driver = None
    if ride.driver_id is not None:
        driver = db.query(User).filter(User.id == ride.driver_id).first()

    return {
        "id": ride.id,
        "passenger_id": ride.passenger_id,
        "driver_id": ride.driver_id,
        "driver_name": driver.full_name if driver else None,
        "driver_vehicle_type": driver.vehicle_type if driver else None,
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
        "status": ride.status.value if hasattr(ride.status, "value") else str(ride.status),
        "created_at": ride.created_at,
    }


def calculate_ride_estimate(data: RideCreate, db: Session | None = None):
    estimate = calculate_fare(
        data.pickup_latitude,
        data.pickup_longitude,
        data.destination_latitude,
        data.destination_longitude,
        vehicle_type=data.vehicle_type,
    )

    predicted_duration = ceil(
        predict_trip_duration(estimate["distance_km"])
    )

    final_estimate = calculate_fare(
        data.pickup_latitude,
        data.pickup_longitude,
        data.destination_latitude,
        data.destination_longitude,
        vehicle_type=data.vehicle_type,
        duration_override=predicted_duration,
    )

    base_fare = final_estimate["estimated_fare"]
    surge_multiplier = 1.0
    demand_level = "Normal"
    surge_reason = "Standard off-peak pricing"

    if db is not None:
        demand = predict_demand(db)
        surge_multiplier = demand["surge_multiplier"]
        demand_level = demand["demand_level"]
        surge_reason = demand["reason"]

    final_estimate["base_fare"] = base_fare
    final_estimate["estimated_fare"] = round(base_fare * surge_multiplier, 2)
    final_estimate["surge_multiplier"] = surge_multiplier
    final_estimate["demand_level"] = demand_level
    final_estimate["surge_reason"] = surge_reason

    return final_estimate


@router.post("/fare", response_model=FareResponse)
def estimate_fare(
    data: RideCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(
            status_code=403,
            detail="Passenger access required"
        )

    try:
        return calculate_ride_estimate(data, db=db)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="Could not calculate ride estimate"
        ) from exc


@router.post("/", response_model=RideResponse, status_code=201)
async def create_ride(
    data: RideCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(
            status_code=403,
            detail="Only passengers can book rides"
        )

    try:
        estimate = calculate_ride_estimate(data, db=db)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="Ride estimation failed"
        ) from exc

    # Create the ride without assigning a driver.
    ride = Ride(
        passenger_id=current_user.id,
        driver_id=None,
        pickup_address=data.pickup_address,
        destination_address=data.destination_address,
        pickup_latitude=data.pickup_latitude,
        pickup_longitude=data.pickup_longitude,
        destination_latitude=data.destination_latitude,
        destination_longitude=data.destination_longitude,
        vehicle_type=data.vehicle_type,
        distance_km=estimate["distance_km"],
        estimated_duration_min=estimate["estimated_duration_min"],
        estimated_fare=estimate["estimated_fare"],
        status=RideStatus.SEARCHING
    )

    try:
        db.add(ride)
        db.commit()
        db.refresh(ride)

    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not create ride"
        ) from exc

    # Publish ride booking event.
    try:
        await publish_ride_event(
            event_type="ride_booked",
            ride_id=ride.id,
            passenger_id=current_user.id
        )
    except Exception as exc:
        print(f"Kafka ride event failed: {exc}")

    return _serialize_ride(db, ride)


@router.get("/", response_model=list[RideResponse])
def get_my_rides(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role == UserRole.DRIVER:
        rides = (
            db.query(Ride)
            .filter(Ride.driver_id == current_user.id)
            .order_by(Ride.created_at.desc())
            .all()
        )
    else:
        rides = (
            db.query(Ride)
            .filter(Ride.passenger_id == current_user.id)
            .order_by(Ride.created_at.desc())
            .all()
        )

    return [_serialize_ride(db, ride) for ride in rides]


@router.get("/{ride_id}", response_model=RideResponse)
def get_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ride = db.query(Ride).filter(Ride.id == ride_id).first()

    if not ride:
        raise HTTPException(
            status_code=404,
            detail="Ride not found"
        )

    if (
        ride.passenger_id != current_user.id
        and ride.driver_id != current_user.id
        and current_user.role != UserRole.ADMIN
    ):
        raise HTTPException(
            status_code=403,
            detail="Not authorized to view this ride"
        )

    return _serialize_ride(db, ride)


@router.post("/{ride_id}/cancel", response_model=RideResponse)
async def cancel_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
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

    if ride.passenger_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Not authorized"
        )

    if ride.status not in (
        RideStatus.REQUESTED,
        RideStatus.SEARCHING,
        RideStatus.DRIVER_ASSIGNED
    ):
        raise HTTPException(
            status_code=400,
            detail="Ride cannot be cancelled now"
        )

    ride.status = RideStatus.CANCELLED

    try:
        db.commit()
        db.refresh(ride)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not cancel ride"
        ) from exc

    try:
        await publish_ride_event(
            event_type="ride_cancelled",
            ride_id=ride.id,
            passenger_id=current_user.id
        )
    except Exception as exc:
        print(f"Kafka cancellation event failed: {exc}")

    await manager.broadcast(
        ride.id,
        {
            "event": "ride_cancelled",
            "ride_id": ride.id,
            "status": ride.status.value
        }
    )

    return _serialize_ride(db, ride)
