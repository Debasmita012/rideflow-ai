
from pydantic import BaseModel, Field, ConfigDict
from datetime import datetime

from app.models.payment import PaymentMethod, PaymentStatus


class PaymentCreate(BaseModel):
    ride_id: int
    method: PaymentMethod


class PaymentResponse(BaseModel):
    id: int
    ride_id: int
    passenger_id: int
    amount: float
    method: PaymentMethod
    status: PaymentStatus
    transaction_reference: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
