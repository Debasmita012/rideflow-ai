from datetime import datetime
from sqlalchemy.orm import Session

from app.models.ride import Ride, RideStatus
from app.services.driver_service import count_online_drivers


def _time_of_day_multiplier(hour: int, is_weekend: bool) -> tuple[float, str]:
    if 8 <= hour <= 10:
        return 1.25, "Morning commute peak"
    if 17 <= hour <= 20:
        return 1.35, "Evening rush hour"
    if hour >= 22 or hour <= 5:
        return 1.15, "Late-night demand surcharge"
    if is_weekend and 12 <= hour <= 16:
        return 1.1, "Weekend afternoon demand"
    return 1.0, "Standard off-peak pricing"


def predict_demand(
    db: Session,
    hour: int | None = None,
    day_of_week: int | None = None,
) -> dict:
    """
    Predict current ride demand and calculate a transparent surge multiplier
    using time-of-day patterns and live supply/demand ratios.
    """
    now = datetime.now()
    if hour is None:
        hour = now.hour
    if day_of_week is None:
        day_of_week = now.weekday()

    is_weekend = day_of_week >= 5
    time_mult, time_reason = _time_of_day_multiplier(hour, is_weekend)

    active_requests = (
        db.query(Ride)
        .filter(Ride.status.in_([RideStatus.REQUESTED, RideStatus.SEARCHING]))
        .count()
    )

    try:
        online_drivers = count_online_drivers()
    except Exception:
        online_drivers = 0

    # Supply-demand ratio adjustment (bounded safely between 1.0x and 1.8x)
    ratio_boost = 0.0
    if active_requests > 0:
        if online_drivers == 0:
            ratio_boost = 0.25
        else:
            ratio = active_requests / online_drivers
            if ratio >= 3.0:
                ratio_boost = 0.35
            elif ratio >= 2.0:
                ratio_boost = 0.25
            elif ratio >= 1.2:
                ratio_boost = 0.15

    multiplier = round(min(max(time_mult + ratio_boost, 1.0), 1.8), 2)

    if multiplier >= 1.5:
        level = "Peak"
    elif multiplier >= 1.25:
        level = "High"
    elif multiplier > 1.0:
        level = "Moderate"
    else:
        level = "Normal"

    reason = time_reason
    if ratio_boost > 0:
        reason = (
            f"{time_reason} · High request-to-driver ratio "
            f"({active_requests} waiting / {online_drivers} online)"
        )

    return {
        "demand_level": level,
        "surge_multiplier": multiplier,
        "active_requests": active_requests,
        "online_drivers": online_drivers,
        "hour": hour,
        "is_weekend": is_weekend,
        "reason": reason,
    }


def forecast_next_hours(db: Session, hours_ahead: int = 6) -> list[dict]:
    now = datetime.now()
    forecast = []
    for offset in range(hours_ahead):
        target_hour = (now.hour + offset) % 24
        is_weekend = now.weekday() >= 5
        mult, reason = _time_of_day_multiplier(target_hour, is_weekend)
        forecast.append(
            {
                "hour_label": f"{target_hour:02d}:00",
                "surge_multiplier": mult,
                "demand_level": (
                    "High" if mult >= 1.25 else "Moderate" if mult > 1.0 else "Normal"
                ),
                "reason": reason,
            }
        )
    return forecast
