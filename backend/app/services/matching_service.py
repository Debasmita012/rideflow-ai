
from sqlalchemy.orm import Session

from app.models.user import User, UserRole
from app.services.driver_service import find_nearby_drivers


def match_nearest_driver(
    db: Session,
    pickup_latitude: float,
    pickup_longitude: float,
    vehicle_type: str,
    radius_km: float = 5,
):
    # Find online drivers within the requested radius.
    nearby_drivers = find_nearby_drivers(
        latitude=pickup_latitude,
        longitude=pickup_longitude,
        radius_km=radius_km,
    )

    if not nearby_drivers:
        return None

    # Extract nearby driver IDs.
    driver_ids = [
        driver["driver_id"]
        for driver in nearby_drivers
    ]

    # Retrieve only active drivers with the requested vehicle category.
    compatible_driver_ids = {
        driver.id
        for driver in (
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

    # Nearby drivers are already sorted by distance.
    for driver in nearby_drivers:
        if driver["driver_id"] in compatible_driver_ids:
            return driver

    return None
