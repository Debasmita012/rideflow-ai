from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.v1.endpoints.users import get_current_user
from app.db.database import get_db
from app.models.features import ScheduledRide, ScheduledRideStatus, Wallet, WalletTransaction
from app.models.ride import Ride, RideStatus
from app.models.user import User, UserRole
from app.schemas.features import PromoRequest, ScheduledRideCreate, SupportQuestion
from app.services.fare_service import calculate_fare

router = APIRouter(prefix="/features", tags=["Standout Features"])


def _passenger(user: User):
    if user.role != UserRole.PASSENGER:
        raise HTTPException(status_code=403, detail="Passenger access required")


def _wallet(db: Session, user_id: int) -> Wallet:
    wallet = db.query(Wallet).filter(Wallet.user_id == user_id).first()
    if not wallet:
        wallet = Wallet(user_id=user_id, balance=0.0, loyalty_points=0)
        db.add(wallet)
        db.flush()
    return wallet


@router.post("/scheduled-rides", status_code=201)
def schedule_ride(data: ScheduledRideCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _passenger(current_user)
    when = data.scheduled_for
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    if when <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Scheduled time must be in the future")
    estimate = calculate_fare(data.pickup_latitude, data.pickup_longitude, data.destination_latitude, data.destination_longitude, vehicle_type=data.vehicle_type)
    item = ScheduledRide(passenger_id=current_user.id, pickup_address=data.pickup_address, destination_address=data.destination_address,
        pickup_latitude=data.pickup_latitude, pickup_longitude=data.pickup_longitude, destination_latitude=data.destination_latitude,
        destination_longitude=data.destination_longitude, vehicle_type=data.vehicle_type, estimated_fare=estimate["estimated_fare"], scheduled_for=when)
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "status": item.status.value, "scheduled_for": item.scheduled_for, "estimated_fare": item.estimated_fare,
            "pickup_address": item.pickup_address, "destination_address": item.destination_address, "vehicle_type": item.vehicle_type}


@router.get("/scheduled-rides")
def scheduled_rides(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _passenger(current_user)
    rows = db.query(ScheduledRide).filter(ScheduledRide.passenger_id == current_user.id).order_by(ScheduledRide.scheduled_for).all()
    return [{"id": r.id, "status": r.status.value, "scheduled_for": r.scheduled_for, "estimated_fare": r.estimated_fare,
             "pickup_address": r.pickup_address, "destination_address": r.destination_address, "vehicle_type": r.vehicle_type} for r in rows]


@router.delete("/scheduled-rides/{scheduled_id}")
def cancel_scheduled_ride(scheduled_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _passenger(current_user)
    row = db.query(ScheduledRide).filter(ScheduledRide.id == scheduled_id, ScheduledRide.passenger_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Scheduled ride not found")
    if row.status != ScheduledRideStatus.SCHEDULED:
        raise HTTPException(status_code=409, detail="Scheduled ride is no longer active")
    row.status = ScheduledRideStatus.CANCELLED
    db.commit()
    return {"id": row.id, "status": row.status.value}


@router.get("/pool-suggestions")
def pool_suggestions(ride_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    ride = db.query(Ride).filter(Ride.id == ride_id, Ride.passenger_id == current_user.id).first()
    if not ride:
        raise HTTPException(status_code=404, detail="Ride not found")
    candidates = db.query(Ride).filter(Ride.id != ride.id, Ride.driver_id.is_(None), Ride.status.in_([RideStatus.REQUESTED, RideStatus.SEARCHING]), Ride.vehicle_type == ride.vehicle_type).limit(20).all()
    suggestions = []
    for other in candidates:
        pickup_gap = abs(other.pickup_latitude - ride.pickup_latitude) + abs(other.pickup_longitude - ride.pickup_longitude)
        destination_gap = abs(other.destination_latitude - ride.destination_latitude) + abs(other.destination_longitude - ride.destination_longitude)
        if pickup_gap <= 0.08 and destination_gap <= 0.12:
            suggestions.append({"ride_id": other.id, "pickup_address": other.pickup_address, "destination_address": other.destination_address, "compatibility": "Compatible route"})
    return {"count": len(suggestions), "suggestions": suggestions}


@router.get("/wallet")
def get_wallet(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _passenger(current_user)
    wallet = _wallet(db, current_user.id)
    db.commit()
    transactions = db.query(WalletTransaction).filter(WalletTransaction.wallet_id == wallet.id).order_by(WalletTransaction.created_at.desc()).limit(20).all()
    return {"balance": round(wallet.balance, 2), "loyalty_points": wallet.loyalty_points,
            "transactions": [{"amount": t.amount, "points": t.points, "description": t.description, "created_at": t.created_at} for t in transactions]}


@router.post("/wallet/promo")
def redeem_promo(data: PromoRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    _passenger(current_user)
    rewards = {"WELCOME10": (10.0, 100), "RIDEFLOW25": (25.0, 250)}
    reward = rewards.get(data.code.strip().upper())
    if not reward:
        raise HTTPException(status_code=400, detail="Promo code is invalid or expired")
    wallet = _wallet(db, current_user.id)
    reference = f"PROMO-{data.code.upper()}-{current_user.id}"
    if db.query(WalletTransaction).filter(WalletTransaction.reference == reference).first():
        raise HTTPException(status_code=409, detail="Promo code has already been redeemed")
    amount, points = reward
    wallet.balance += amount
    wallet.loyalty_points += points
    db.add(WalletTransaction(wallet_id=wallet.id, amount=amount, points=points, description=f"Promo {data.code.upper()}", reference=reference))
    db.commit()
    return {"balance": round(wallet.balance, 2), "loyalty_points": wallet.loyalty_points, "message": "Promo applied successfully"}


@router.post("/support")
def support(data: SupportQuestion, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    question = data.question.lower()
    ride = None
    if data.ride_id is not None:
        ride = db.query(Ride).filter(Ride.id == data.ride_id, Ride.passenger_id == current_user.id).first()
        if not ride:
            raise HTTPException(status_code=404, detail="Ride not found for this account")
    if "cancel" in question:
        answer = "You can cancel a ride while it is searching, requested, or driver-assigned from the ride screen."
    elif "payment" in question or "pay" in question:
        answer = f"Payment is available after completion. The current recorded fare is ₹{ride.estimated_fare:.2f}." if ride else "Payments are available after a ride is completed; open My Rides to view the receipt."
    elif "sos" in question or "emergency" in question:
        answer = "During an active ride, use the SOS button to notify the RideFlow safety desk with the ride and location context."
    elif "wallet" in question or "reward" in question:
        answer = "Your Wallet page shows ride credits, promo rewards, and loyalty points."
    elif ride:
        answer = f"Ride #{ride.id} is currently {ride.status.value.replace('_', ' ')}. Its estimated fare is ₹{ride.estimated_fare:.2f}."
    else:
        answer = "I can help with booking, ride status, payment, cancellation, SOS, wallet, and rewards. Include a ride number for ride-specific answers."
    return {"answer": answer, "verified": True, "source": "RideFlow account and policy data"}
