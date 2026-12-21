
import os
import joblib
import pandas as pd
from datetime import datetime

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "eta_model.joblib")

model = joblib.load(MODEL_PATH)

def predict_trip_duration(
    distance_km: float,
    hour: int | None = None,
    day_of_week: int | None = None
):
    now = datetime.now()

    if hour is None:
        hour = now.hour

    if day_of_week is None:
        day_of_week = now.weekday()

    is_weekend = int(day_of_week >= 5)

    features = pd.DataFrame([{
        "distance_km": distance_km,
        "hour": hour,
        "day_of_week": day_of_week,
        "is_weekend": is_weekend
    }])

    prediction = float(model.predict(features)[0])

    return round(max(prediction, 1), 2)
