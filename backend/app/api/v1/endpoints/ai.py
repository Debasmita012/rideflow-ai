
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.v1.endpoints.users import get_current_user
from app.models.user import User
from app.ai.predict_eta import predict_trip_duration

router = APIRouter(prefix="/ai", tags=["AI Predictions"])

class ETAPredictionRequest(BaseModel):
    distance_km: float = Field(gt=0, le=200)

class ETAPredictionResponse(BaseModel):
    distance_km: float
    predicted_duration_minutes: float
    model: str

@router.post("/predict-eta", response_model=ETAPredictionResponse)
def predict_eta(
    data: ETAPredictionRequest,
    current_user: User = Depends(get_current_user)
):
    try:
        duration = predict_trip_duration(data.distance_km)

        return ETAPredictionResponse(
            distance_km=data.distance_km,
            predicted_duration_minutes=duration,
            model="XGBoost"
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="ETA prediction failed"
        ) from exc
