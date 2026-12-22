
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
import jwt

from app.core.config import settings
from app.db.database import SessionLocal
from app.models.ride import Ride
from app.models.user import User, UserRole
from app.realtime.manager import manager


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

        await websocket.send_json({
            "event": "tracking_connected",
            "ride_id": ride_id
        })

        while True:
            # Keep the connection alive.
            await websocket.receive_text()

    except WebSocketDisconnect:
        await manager.disconnect(ride_id, websocket)

    except (jwt.InvalidTokenError, ValueError, KeyError):
        await websocket.close(code=1008)

    finally:
        db.close()
