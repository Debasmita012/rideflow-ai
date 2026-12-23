
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.models.payment import Payment, PaymentStatus
from app.api.v1.endpoints.users import get_current_user

router = APIRouter(prefix="/admin", tags=["Admin"])


def require_admin(
    current_user: User = Depends(get_current_user)
):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )
    return current_user


@router.get("/dashboard")
def dashboard(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    total_users = db.query(User).count()

    total_passengers = db.query(User).filter(
        User.role == UserRole.PASSENGER
    ).count()

    total_drivers = db.query(User).filter(
        User.role == UserRole.DRIVER
    ).count()

    total_rides = db.query(Ride).count()

    completed_rides = db.query(Ride).filter(
        Ride.status == RideStatus.COMPLETED
    ).count()

    cancelled_rides = db.query(Ride).filter(
        Ride.status == RideStatus.CANCELLED
    ).count()

    active_rides = db.query(Ride).filter(
        Ride.status.in_([
            RideStatus.REQUESTED,
            RideStatus.SEARCHING,
            RideStatus.DRIVER_ASSIGNED
        ])
    ).count()

    successful_payments = db.query(Payment).filter(
        Payment.status == PaymentStatus.SUCCESS
    ).count()

    total_revenue = db.query(
        func.coalesce(func.sum(Payment.amount), 0)
    ).filter(
        Payment.status == PaymentStatus.SUCCESS
    ).scalar()

    return {
        "users": {
            "total": total_users,
            "passengers": total_passengers,
            "drivers": total_drivers
        },
        "rides": {
            "total": total_rides,
            "active": active_rides,
            "completed": completed_rides,
            "cancelled": cancelled_rides
        },
        "payments": {
            "successful_transactions": successful_payments,
            "total_revenue": float(total_revenue)
        }
    }


@router.get("/users")
def list_users(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    users = db.query(User).order_by(
        User.created_at.desc()
    ).all()

    return [
        {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
            "is_active": user.is_active
        }
        for user in users
    ]


@router.get("/rides")
def list_rides(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    rides = db.query(Ride).order_by(
        Ride.created_at.desc()
    ).all()

    return [
        {
            "id": ride.id,
            "passenger_id": ride.passenger_id,
            "driver_id": ride.driver_id,
            "pickup": ride.pickup_address,
            "destination": ride.destination_address,
            "fare": ride.estimated_fare,
            "status": ride.status,
            "created_at": ride.created_at
        }
        for ride in rides
    ]


@router.get("/payments")
def list_payments(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    payments = db.query(Payment).order_by(
        Payment.created_at.desc()
    ).all()

    return [
        {
            "id": payment.id,
            "ride_id": payment.ride_id,
            "passenger_id": payment.passenger_id,
            "amount": payment.amount,
            "method": payment.method,
            "status": payment.status,
            "transaction_reference": payment.transaction_reference
        }
        for payment in payments
    ]
