
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, ConfigDict


VehicleType = Literal["go", "comfort", "xl", "premium"]


class RideCreate(BaseModel):
    pickup_address: str = Field(min_length=2, max_length=255)
    destination_address: str = Field(min_length=2, max_length=255)

    pickup_latitude: float = Field(ge=-90, le=90)
    pickup_longitude: float = Field(ge=-180, le=180)

    destination_latitude: float = Field(ge=-90, le=90)
    destination_longitude: float = Field(ge=-180, le=180)

    vehicle_type: VehicleType = "go"


class FareResponse(BaseModel):
    distance_km: float
    estimated_duration_min: int
    estimated_fare: float
    vehicle_type: VehicleType
    base_fare: float | None = None
    surge_multiplier: float = 1.0
    demand_level: str = "Normal"
    surge_reason: str = "Standard off-peak pricing"


class RideResponse(BaseModel):
    id: int
    passenger_id: int
    driver_id: int | None = None
    driver_name: str | None = None
    driver_vehicle_type: str | None = None

    pickup_address: str
    destination_address: str
    pickup_latitude: float | None = None
    pickup_longitude: float | None = None
    destination_latitude: float | None = None
    destination_longitude: float | None = None

    vehicle_type: VehicleType

    distance_km: float
    estimated_duration_min: int
    estimated_fare: float

    status: str
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)
