
import os
import numpy as np
import pandas as pd
import joblib

from xgboost import XGBRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.abspath(os.path.join(BASE_DIR, "../../data"))

os.makedirs(DATA_DIR, exist_ok=True)

np.random.seed(42)

# Generate synthetic trip data
n = 10000

distance = np.random.uniform(1, 30, n)
hour = np.random.randint(0, 24, n)
day_of_week = np.random.randint(0, 7, n)
is_weekend = (day_of_week >= 5).astype(int)

# Simulate slower travel during peak hours
traffic_factor = np.where(
    ((hour >= 8) & (hour <= 11)) |
    ((hour >= 17) & (hour <= 20)),
    1.45,
    1.0
)

average_speed = np.random.uniform(20, 35, n)

duration = (
    (distance / average_speed) * 60 * traffic_factor
    + np.random.normal(0, 3, n)
)

duration = np.maximum(duration, 3)

df = pd.DataFrame({
    "distance_km": distance,
    "hour": hour,
    "day_of_week": day_of_week,
    "is_weekend": is_weekend,
    "duration_min": duration
})

csv_path = os.path.join(DATA_DIR, "eta_training.csv")
df.to_csv(csv_path, index=False)

features = [
    "distance_km",
    "hour",
    "day_of_week",
    "is_weekend"
]

X = df[features]
y = df["duration_min"]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42
)

model = XGBRegressor(
    n_estimators=300,
    max_depth=5,
    learning_rate=0.05,
    subsample=0.8,
    colsample_bytree=0.8,
    objective="reg:squarederror",
    random_state=42
)

model.fit(X_train, y_train)

predictions = model.predict(X_test)

mae = mean_absolute_error(y_test, predictions)
rmse = np.sqrt(mean_squared_error(y_test, predictions))
r2 = r2_score(y_test, predictions)

model_path = os.path.join(BASE_DIR, "eta_model.joblib")
joblib.dump(model, model_path)

print("ETA MODEL TRAINED SUCCESSFULLY")
print(f"Training records: {len(X_train)}")
print(f"Testing records: {len(X_test)}")
print(f"MAE: {mae:.2f} minutes")
print(f"RMSE: {rmse:.2f} minutes")
print(f"R2 Score: {r2:.4f}")
print(f"Model saved at: {model_path}")
