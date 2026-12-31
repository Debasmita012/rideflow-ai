from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.ride import VehicleType


class ScheduledRideCreate(BaseModel):
    pickup_address: str = Field(min_length=2, max_length=255)
    destination_address: str = Field(min_length=2, max_length=255)
    pickup_latitude: float = Field(ge=-90, le=90)
    pickup_longitude: float = Field(ge=-180, le=180)
    destination_latitude: float = Field(ge=-90, le=90)
    destination_longitude: float = Field(ge=-180, le=180)
    vehicle_type: VehicleType = "go"
    scheduled_for: datetime


class SupportQuestion(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    ride_id: int | None = None


class PromoRequest(BaseModel):
    code: str = Field(min_length=3, max_length=30)
