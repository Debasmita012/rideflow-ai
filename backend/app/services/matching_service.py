import math
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.ride import Ride, RideStatus
from app.models.user import User, UserRole
from app.services.driver_service import find_nearby_drivers
from app.services.fare_service import AVERAGE_SPEED_KMPH


def rank_compatible_drivers(
    db: Session,
    pickup_latitude: float,
    pickup_longitude: float,
    vehicle_type: str,
    radius_km: float = 10,
) -> list[dict]:
    """
    Intelligently rank nearby online drivers using a weighted score combining:
    - Distance & pickup ETA (closer drivers score higher)
    - Current availability (excludes drivers already on active trips)
    - Workload fairness (drivers with fewer completed trips get a slight boost)
    """
    nearby_drivers = find_nearby_drivers(
        latitude=pickup_latitude,
        longitude=pickup_longitude,
        radius_km=radius_km,
    )

    if not nearby_drivers:
        return []

    driver_ids = [d["driver_id"] for d in nearby_drivers]

    # Only active drivers matching the requested vehicle category.
    eligible_users = {
        u.id: u
        for u in (
            db.query(User)
            .filter(
                User.id.in_(driver_ids),
                User.role == UserRole.DRIVER,
                User.is_active.is_(True),
                User.vehicle_type == vehicle_type,
            )
            .all()
        )
    }

    if not eligible_users:
        return []

    # Exclude drivers who already have an active ride.
    busy_driver_ids = {
        row[0]
        for row in (
            db.query(Ride.driver_id)
            .filter(
                Ride.driver_id.in_(list(eligible_users.keys())),
                Ride.status.in_([
                    RideStatus.DRIVER_ASSIGNED,
                    RideStatus.IN_PROGRESS,
                ]),
            )
            .all()
        )
    }

    # Count completed trips for workload fairness scoring.
    completed_counts = dict(
        db.query(Ride.driver_id, func.count(Ride.id))
        .filter(
            Ride.driver_id.in_(list(eligible_users.keys())),
            Ride.status == RideStatus.COMPLETED,
        )
        .group_by(Ride.driver_id)
        .all()
    )

    ranked = []
    for driver in nearby_drivers:
        did = driver["driver_id"]
        if did not in eligible_users or did in busy_driver_ids:
            continue

        user = eligible_users[did]
        distance_km = float(driver["distance_km"])
        pickup_eta_min = max(1, math.ceil((distance_km / AVERAGE_SPEED_KMPH) * 60))
        completed_trips = int(completed_counts.get(did, 0))

        # Weighted score out of 100:
        # 70 pts proximity/ETA + 20 pts idle availability + 10 pts fairness
        proximity_score = max(0.0, 70.0 * (1.0 - min(distance_km / max(radius_km, 1.0), 1.0)))
        availability_score = 20.0
        fairness_score = max(2.0, 10.0 - min(completed_trips, 8))
        total_score = round(proximity_score + availability_score + fairness_score, 1)

        ranked.append(
            {
                "driver_id": did,
                "full_name": user.full_name,
                "vehicle_type": user.vehicle_type,
                "distance_km": distance_km,
                "pickup_eta_min": pickup_eta_min,
                "completed_trips": completed_trips,
                "latitude": driver["latitude"],
                "longitude": driver["longitude"],
                "match_score": total_score,
            }
        )

    ranked.sort(key=lambda item: (-item["match_score"], item["distance_km"]))
    return ranked


def match_nearest_driver(
    db: Session,
    pickup_latitude: float,
    pickup_longitude: float,
    vehicle_type: str,
    radius_km: float = 5,
):
    ranked = rank_compatible_drivers(
        db=db,
        pickup_latitude=pickup_latitude,
        pickup_longitude=pickup_longitude,
        vehicle_type=vehicle_type,
        radius_km=radius_km,
    )
    return ranked[0] if ranked else None
