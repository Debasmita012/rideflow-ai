
import math

AVERAGE_SPEED_KMPH = 25.0
ROAD_DISTANCE_FACTOR = 1.3

VEHICLE_PRICING = {
    "go": {
        "base_fare": 30.0,
        "per_km_rate": 12.0,
        "per_minute_rate": 1.5,
        "minimum_fare": 50.0,
        "multiplier": 1.0,
    },
    "comfort": {
        "base_fare": 40.0,
        "per_km_rate": 15.0,
        "per_minute_rate": 1.5,
        "minimum_fare": 70.0,
        "multiplier": 1.25,
    },
    "xl": {
        "base_fare": 55.0,
        "per_km_rate": 18.0,
        "per_minute_rate": 2.0,
        "minimum_fare": 100.0,
        "multiplier": 1.6,
    },
    "premium": {
        "base_fare": 80.0,
        "per_km_rate": 22.0,
        "per_minute_rate": 2.5,
        "minimum_fare": 150.0,
        "multiplier": 2.0,
    },
}


def calculate_distance(lat1, lon1, lat2, lon2):
    earth_radius = 6371

    lat1 = math.radians(lat1)
    lat2 = math.radians(lat2)

    delta_lat = lat2 - lat1
    delta_lon = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(delta_lon / 2) ** 2
    )

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return earth_radius * c


def calculate_fare(
    lat1,
    lon1,
    lat2,
    lon2,
    vehicle_type="go",
    duration_override=None
):
    if vehicle_type not in VEHICLE_PRICING:
        raise ValueError("Invalid vehicle category")

    distance = calculate_distance(lat1, lon1, lat2, lon2)

    estimated_road_distance = distance * ROAD_DISTANCE_FACTOR

    duration = (
        duration_override
        if duration_override is not None
        else math.ceil(
            (estimated_road_distance / AVERAGE_SPEED_KMPH) * 60
        )
    )

    pricing = VEHICLE_PRICING[vehicle_type]

    fare = (
        pricing["base_fare"]
        + estimated_road_distance * pricing["per_km_rate"]
        + duration * pricing["per_minute_rate"]
    )

    fare *= pricing["multiplier"]

    return {
        "distance_km": round(estimated_road_distance, 2),
        "estimated_duration_min": duration,
        "estimated_fare": round(
            max(fare, pricing["minimum_fare"]), 2
        ),
        "vehicle_type": vehicle_type,
    }
