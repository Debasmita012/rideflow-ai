
from math import ceil

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.events.producer import publish_ride_event
from app.db.database import get_db
from app.models.ride import Ride, RideStatus
from app.models.user import User, UserRole
from app.schemas.ride import RideCreate, RideResponse
from app.services.fare_service import calculate_fare
from app.services.matching_service import match_nearest_driver
from app.ai.predict_eta import predict_trip_duration
from app.api.v1.endpoints.users import get_current_user


router = APIRouter(prefix="/rides", tags=["Rides"])


def calculate_ride_estimate(data: RideCreate):
    estimate = calculate_fare(
        data.pickup_latitude,
        data.pickup_longitude,
        data.destination_latitude,
        data.destination_longitude
    )

    # Use the trained XGBoost model for the trip duration.
    predicted_duration = ceil(
        predict_trip_duration(estimate["distance_km"])
    )

    # Adjust the time-based fare component using the AI duration.
    duration_difference = (
        predicted_duration - estimate["estimated_duration_min"]
    )

    adjusted_fare = max(
        50.0,
        estimate["estimated_fare"] + duration_difference * 1.5
    )

    return {
        "distance_km": estimate["distance_km"],
        "estimated_duration_min": predicted_duration,
        "estimated_fare": round(adjusted_fare, 2)
    }


@router.post("/fare")
def estimate_fare(
    data: RideCreate,
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(
            status_code=403,
            detail="Passenger access required"
        )

    try:
        return calculate_ride_estimate(data)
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
        estimate = calculate_ride_estimate(data)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="Ride estimation failed"
        ) from exc

    ride = Ride(
        passenger_id=current_user.id,
        pickup_address=data.pickup_address,
        destination_address=data.destination_address,
        pickup_latitude=data.pickup_latitude,
        pickup_longitude=data.pickup_longitude,
        destination_latitude=data.destination_latitude,
        destination_longitude=data.destination_longitude,
        distance_km=estimate["distance_km"],
        estimated_duration_min=estimate["estimated_duration_min"],
        estimated_fare=estimate["estimated_fare"],
        status=RideStatus.SEARCHING
    )

    # Try to find the nearest available driver.
    matched_driver = None

    try:
        matched_driver = match_nearest_driver(
            pickup_latitude=data.pickup_latitude,
            pickup_longitude=data.pickup_longitude,
            radius_km=5
        )
    except Exception as exc:
        # Booking should still work if Redis matching is unavailable.
        print(f"Driver matching failed: {exc}")

    if matched_driver:
        ride.driver_id = matched_driver["driver_id"]
        ride.status = RideStatus.DRIVER_ASSIGNED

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

    try:
        await publish_ride_event(
            event_type="ride_booked",
            ride_id=ride.id,
            passenger_id=current_user.id
        )

        if ride.driver_id is not None:
            await publish_ride_event(
                event_type="ride_driver_assigned",
                ride_id=ride.id,
                passenger_id=current_user.id
            )

    except Exception as exc:
        print(f"Kafka ride event failed: {exc}")

    return ride


@router.get("/", response_model=list[RideResponse])
def get_my_rides(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return (
        db.query(Ride)
        .filter(Ride.passenger_id == current_user.id)
        .order_by(Ride.created_at.desc())
        .all()
    )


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

    return ride


@router.post("/{ride_id}/cancel", response_model=RideResponse)
async def cancel_ride(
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

    if ride.passenger_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Not authorized"
        )

    if ride.status not in (
        RideStatus.REQUESTED,
        RideStatus.SEARCHING
    ):
        raise HTTPException(
            status_code=400,
            detail="Ride cannot be cancelled now"
        )

    ride.status = RideStatus.CANCELLED

    db.commit()
    db.refresh(ride)

    try:
        await publish_ride_event(
            event_type="ride_cancelled",
            ride_id=ride.id,
            passenger_id=current_user.id
        )
    except Exception as exc:
        print(f"Kafka cancellation event failed: {exc}")

    return ride
