from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.v1.endpoints.users import get_current_user
from app.db.database import get_db
from app.events.producer import publish_ride_event
from app.models.ride import Ride
from app.models.safety import SOSAlert, SOSStatus
from app.models.user import User, UserRole
from app.realtime.manager import manager


router = APIRouter(prefix="/safety", tags=["Safety & SOS"])


class SOSCreateRequest(BaseModel):
    ride_id: int
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    note: str | None = Field(default="Emergency SOS triggered", max_length=255)


def _require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


@router.post("/sos", status_code=201)
async def trigger_sos(
    data: SOSCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ride = db.query(Ride).filter(Ride.id == data.ride_id).first()
    if not ride:
        raise HTTPException(status_code=404, detail="Ride not found")

    if (
        current_user.role != UserRole.ADMIN
        and current_user.id not in (ride.passenger_id, ride.driver_id)
    ):
        raise HTTPException(
            status_code=403,
            detail="Not authorized to trigger SOS for this ride",
        )

    alert = SOSAlert(
        ride_id=ride.id,
        user_id=current_user.id,
        latitude=data.latitude if data.latitude is not None else ride.pickup_latitude,
        longitude=data.longitude if data.longitude is not None else ride.pickup_longitude,
        note=(data.note or "Emergency SOS triggered").strip(),
        status=SOSStatus.ACTIVE,
    )

    try:
        db.add(alert)
        db.commit()
        db.refresh(alert)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500, detail="Could not create SOS alert"
        ) from exc

    try:
        await publish_ride_event(
            event_type="sos_triggered",
            ride_id=ride.id,
            passenger_id=ride.passenger_id,
        )
    except Exception as exc:
        print(f"Kafka SOS event failed: {exc}")

    await manager.broadcast(
        ride.id,
        {
            "event": "sos_alert",
            "alert_id": alert.id,
            "ride_id": ride.id,
            "triggered_by": current_user.full_name,
            "latitude": alert.latitude,
            "longitude": alert.longitude,
            "note": alert.note,
        },
    )

    return {
        "id": alert.id,
        "ride_id": alert.ride_id,
        "user_id": alert.user_id,
        "status": alert.status.value,
        "note": alert.note,
        "created_at": alert.created_at,
        "message": "SOS alert dispatched to RideFlow safety desk.",
    }


@router.get("/alerts")
def list_sos_alerts(
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin),
):
    alerts = (
        db.query(SOSAlert)
        .order_by(SOSAlert.created_at.desc())
        .limit(50)
        .all()
    )

    results = []
    for alert in alerts:
        reporter = db.query(User).filter(User.id == alert.user_id).first()
        ride = db.query(Ride).filter(Ride.id == alert.ride_id).first()
        results.append(
            {
                "id": alert.id,
                "ride_id": alert.ride_id,
                "user_id": alert.user_id,
                "reporter_name": reporter.full_name if reporter else f"User #{alert.user_id}",
                "reporter_role": reporter.role.value if reporter else "unknown",
                "pickup_address": ride.pickup_address if ride else None,
                "destination_address": ride.destination_address if ride else None,
                "latitude": alert.latitude,
                "longitude": alert.longitude,
                "note": alert.note,
                "status": alert.status.value,
                "created_at": alert.created_at,
                "resolved_at": alert.resolved_at,
            }
        )

    active_count = sum(1 for a in results if a["status"] == "active")
    return {"active_count": active_count, "alerts": results}


@router.post("/alerts/{alert_id}/resolve")
def resolve_sos_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(_require_admin),
):
    alert = db.query(SOSAlert).filter(SOSAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="SOS alert not found")

    alert.status = SOSStatus.RESOLVED
    alert.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(alert)

    return {
        "id": alert.id,
        "status": alert.status.value,
        "resolved_at": alert.resolved_at,
        "message": "SOS alert marked as resolved.",
    }


@router.get("/share/{ride_id}")
def get_trip_share_summary(
    ride_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ride = db.query(Ride).filter(Ride.id == ride_id).first()
    if not ride:
        raise HTTPException(status_code=404, detail="Ride not found")

    if (
        current_user.role != UserRole.ADMIN
        and current_user.id not in (ride.passenger_id, ride.driver_id)
    ):
        raise HTTPException(
            status_code=403,
            detail="Not authorized to share this ride",
        )

    driver = (
        db.query(User).filter(User.id == ride.driver_id).first()
        if ride.driver_id
        else None
    )
    status_label = (
        ride.status.value if hasattr(ride.status, "value") else str(ride.status)
    )

    share_text = (
        f"RideFlow AI Safety Share — Ride #{ride.id} ({status_label.upper()}). "
        f"From: {ride.pickup_address} -> To: {ride.destination_address}. "
        f"Driver: {driver.full_name if driver else 'Assigning soon'}. "
        f"Vehicle: {ride.vehicle_type.upper()}. ETA: {ride.estimated_duration_min} min."
    )

    return {
        "ride_id": ride.id,
        "status": status_label,
        "driver_name": driver.full_name if driver else None,
        "vehicle_type": ride.vehicle_type,
        "pickup_address": ride.pickup_address,
        "destination_address": ride.destination_address,
        "estimated_duration_min": ride.estimated_duration_min,
        "share_text": share_text,
    }
