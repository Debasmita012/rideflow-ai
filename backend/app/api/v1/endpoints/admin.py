
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.database import get_db
from app.models.user import User, UserRole
from app.models.ride import Ride, RideStatus
from app.models.payment import Payment, PaymentStatus
from app.api.v1.endpoints.users import get_current_user
from app.services.driver_service import count_online_drivers

router = APIRouter(prefix="/admin", tags=["Admin"])


class UserStatusUpdate(BaseModel):
    is_active: bool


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

    try:
        online_drivers = count_online_drivers()
    except Exception:
        online_drivers = 0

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
            RideStatus.DRIVER_ASSIGNED,
            RideStatus.IN_PROGRESS
        ])
    ).count()

    vehicle_rows = (
        db.query(Ride.vehicle_type, func.count(Ride.id))
        .group_by(Ride.vehicle_type)
        .all()
    )
    vehicle_distribution = {
        vehicle: count for vehicle, count in vehicle_rows
    }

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
            "drivers": total_drivers,
            "online_drivers": online_drivers
        },
        "rides": {
            "total": total_rides,
            "active": active_rides,
            "completed": completed_rides,
            "cancelled": cancelled_rides,
            "by_vehicle": vehicle_distribution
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
            "vehicle_type": user.vehicle_type,
            "is_active": user.is_active,
            "created_at": user.created_at
        }
        for user in users
    ]


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    if user_id == admin.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot deactivate your own admin account"
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    user.is_active = payload.is_active
    db.commit()
    db.refresh(user)

    return {
        "id": user.id,
        "full_name": user.full_name,
        "is_active": user.is_active
    }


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
            "vehicle_type": ride.vehicle_type,
            "distance_km": ride.distance_km,
            "estimated_duration_min": ride.estimated_duration_min,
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
            "transaction_reference": payment.transaction_reference,
            "created_at": payment.created_at
        }
        for payment in payments
    ]
