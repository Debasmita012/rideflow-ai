
import uuid

from sqlalchemy.orm import Session

from app.models.payment import (
    Payment,
    PaymentStatus,
    PaymentMethod
)
from app.models.ride import Ride, RideStatus
from app.models.features import Wallet, WalletTransaction


def process_mock_payment(
    db: Session,
    ride_id: int,
    passenger_id: int,
    method: PaymentMethod
):
    ride = (
        db.query(Ride)
        .filter(
            Ride.id == ride_id,
            Ride.passenger_id == passenger_id
        )
        .with_for_update()
        .first()
    )

    if not ride:
        raise ValueError("Ride not found")

    if ride.status != RideStatus.COMPLETED:
        raise ValueError("Payment is allowed only for completed rides")

    existing = db.query(Payment).filter(
        Payment.ride_id == ride_id
    ).first()

    if existing:
        raise ValueError("Payment already exists for this ride")

    payment = Payment(
        ride_id=ride.id,
        passenger_id=passenger_id,
        amount=ride.estimated_fare,
        method=method,
        status=PaymentStatus.SUCCESS,
        transaction_reference=f"MOCK-{uuid.uuid4().hex[:12].upper()}"
    )

    try:
        db.add(payment)
        wallet = db.query(Wallet).filter(Wallet.user_id == passenger_id).first()
        if not wallet:
            wallet = Wallet(user_id=passenger_id, balance=0.0, loyalty_points=0)
            db.add(wallet)
            db.flush()
        reward_points = max(1, int(ride.estimated_fare // 10))
        wallet.loyalty_points += reward_points
        db.add(WalletTransaction(
            wallet_id=wallet.id,
            amount=0.0,
            points=reward_points,
            description=f"Ride #{ride.id} loyalty reward",
            reference=f"RIDE-REWARD-{ride.id}",
        ))
        db.commit()
        db.refresh(payment)
        return payment
    except Exception:
        db.rollback()
        raise


def get_passenger_payments(
    db: Session,
    passenger_id: int
):
    return (
        db.query(Payment)
        .filter(Payment.passenger_id == passenger_id)
        .order_by(Payment.created_at.desc())
        .all()
    )
