
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
import jwt

from app.core.config import settings
from app.db.database import SessionLocal
from app.models.ride import Ride
from app.models.user import User, UserRole
from app.realtime.manager import manager
from app.services.driver_service import get_driver_location


router = APIRouter(tags=["Live Tracking"])


@router.websocket("/ws/rides/{ride_id}")
async def ride_tracking(
    websocket: WebSocket,
    ride_id: int
):
    token = websocket.query_params.get("token")

    if not token:
        await websocket.close(code=1008)
        return

    db: Session = SessionLocal()

    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM]
        )

        user_id = int(payload["sub"])

        user = db.query(User).filter(
            User.id == user_id
        ).first()

        ride = db.query(Ride).filter(
            Ride.id == ride_id
        ).first()

        if not user or not user.is_active or not ride:
            await websocket.close(code=1008)
            return

        if (
            user.role != UserRole.ADMIN
            and user.id not in (
                ride.passenger_id,
                ride.driver_id
            )
        ):
            await websocket.close(code=1008)
            return

        await manager.connect(ride_id, websocket)

        driver_info = None
        if ride.driver_id is not None:
            driver = db.query(User).filter(User.id == ride.driver_id).first()
            if driver:
                driver_info = {
                    "driver_id": driver.id,
                    "driver_name": driver.full_name,
                    "vehicle_type": driver.vehicle_type,
                }
            try:
                coords = get_driver_location(ride.driver_id)
                if coords is not None and driver_info is not None:
                    driver_info["latitude"] = coords[0]
                    driver_info["longitude"] = coords[1]
            except Exception:
                pass

        await websocket.send_json({
            "event": "tracking_connected",
            "ride_id": ride_id,
            "status": ride.status.value if hasattr(ride.status, "value") else str(ride.status),
            "driver_id": ride.driver_id,
            **(driver_info or {}),
        })

        while True:
            # Keep the connection alive.
            message = await websocket.receive_text()
            if message == "ping":
                await websocket.send_json({"event": "pong"})

    except WebSocketDisconnect:
        await manager.disconnect(ride_id, websocket)

    except (jwt.InvalidTokenError, ValueError, KeyError):
        await websocket.close(code=1008)

    finally:
        db.close()
