
from app.services.driver_service import find_nearby_drivers


def match_nearest_driver(
    pickup_latitude: float,
    pickup_longitude: float,
    radius_km: float = 5
):
    drivers = find_nearby_drivers(
        latitude=pickup_latitude,
        longitude=pickup_longitude,
        radius_km=radius_km
    )

    if not drivers:
        return None

    # Drivers are already sorted by distance.
    return drivers[0]
