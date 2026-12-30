
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.user import User, UserRole
from app.schemas.payment import PaymentCreate, PaymentResponse
from app.api.v1.endpoints.users import get_current_user
from app.services.payment_service import (
    process_mock_payment,
    get_passenger_payments
)

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.post("/process", response_model=PaymentResponse)
def process_payment(
    data: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(
            status_code=403,
            detail="Passenger access required"
        )

    try:
        return process_mock_payment(
            db=db,
            ride_id=data.ride_id,
            passenger_id=current_user.id,
            method=data.method
        )

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        ) from exc


from app.models.payment import Payment
from app.models.ride import Ride


@router.get("/my-payments", response_model=list[PaymentResponse])
def my_payments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.PASSENGER:
        raise HTTPException(
            status_code=403,
            detail="Passenger access required"
        )

    return get_passenger_payments(db, current_user.id)


@router.get("/ride/{ride_id}", response_model=PaymentResponse | None)
def get_payment_for_ride(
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
            detail="Not authorized to view this payment"
        )

    return db.query(Payment).filter(Payment.ride_id == ride_id).first()
