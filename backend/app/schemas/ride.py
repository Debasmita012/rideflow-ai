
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


class RideResponse(BaseModel):
    id: int
    passenger_id: int
    driver_id: int | None = None

    pickup_address: str
    destination_address: str

    vehicle_type: VehicleType

    distance_km: float
    estimated_duration_min: int
    estimated_fare: float

    status: str

    model_config = ConfigDict(from_attributes=True)
