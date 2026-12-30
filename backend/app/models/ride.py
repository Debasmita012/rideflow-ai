
from sqlalchemy import (
    Column, Integer, Float, String,
    DateTime, ForeignKey, Enum
)
from sqlalchemy.sql import func
import enum

from app.db.database import Base



class RideStatus(str, enum.Enum):
    REQUESTED = "requested"
    SEARCHING = "searching"
    DRIVER_ASSIGNED = "driver_assigned"
    IN_PROGRESS = "in_progress"
    CANCELLED = "cancelled"
    COMPLETED = "completed"



class Ride(Base):
    __tablename__ = "rides"

    id = Column(Integer, primary_key=True, index=True)

    passenger_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    driver_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    pickup_address = Column(String(255), nullable=False)
    destination_address = Column(String(255), nullable=False)

    pickup_latitude = Column(Float, nullable=False)
    pickup_longitude = Column(Float, nullable=False)

    destination_latitude = Column(Float, nullable=False)
    destination_longitude = Column(Float, nullable=False)

    # Selected vehicle category
    vehicle_type = Column(
        String(20),
        nullable=False,
        default="go",
        server_default="go"
    )

    distance_km = Column(Float, nullable=False)
    estimated_duration_min = Column(Integer, nullable=False)
    estimated_fare = Column(Float, nullable=False)

    status = Column(
        Enum(RideStatus),
        default=RideStatus.REQUESTED,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
