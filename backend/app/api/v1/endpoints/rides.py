
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.ride import Ride, RideStatus
from app.models.user import User, UserRole
from app.schemas.ride import RideCreate, RideResponse
from app.services.fare_service import calculate_fare
from app.api.v1.endpoints.users import get_current_user


router = APIRouter(prefix="/rides", tags=["Rides"])


def calculate_ride_estimate(data):
    return calculate_fare(
        data.pickup_latitude,
        data.pickup_longitude,
        data.destination_latitude,
        data.destination_longitude
    )


@router.post("/fare")
def estimate_fare(
    data: RideCreate,
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(403, "Passenger access required")

    return calculate_ride_estimate(data)


@router.post("/", response_model=RideResponse, status_code=201)
def create_ride(
    data: RideCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(403, "Only passengers can book rides")

    estimate = calculate_ride_estimate(data)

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
        status=RideStatus.REQUESTED
    )

    db.add(ride)
    db.commit()
    db.refresh(ride)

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
        raise HTTPException(404, "Ride not found")

    if (
        ride.passenger_id != current_user.id
        and ride.driver_id != current_user.id
        and current_user.role != UserRole.ADMIN
    ):
        raise HTTPException(403, "Not authorized to view this ride")

    return ride


@router.post("/{ride_id}/cancel", response_model=RideResponse)
def cancel_ride(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ride = db.query(Ride).filter(Ride.id == ride_id).first()

    if not ride:
        raise HTTPException(404, "Ride not found")

    if ride.passenger_id != current_user.id:
        raise HTTPException(403, "Not authorized")

    if ride.status not in (
        RideStatus.REQUESTED,
        RideStatus.SEARCHING
    ):
        raise HTTPException(400, "Ride cannot be cancelled now")

    ride.status = RideStatus.CANCELLED

    db.commit()
    db.refresh(ride)

    return ride
