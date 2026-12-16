
import math

BASE_FARE = 30.0
PER_KM_RATE = 12.0
PER_MINUTE_RATE = 1.5
MINIMUM_FARE = 50.0

AVERAGE_SPEED_KMPH = 25.0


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


def calculate_fare(lat1, lon1, lat2, lon2):
    distance = calculate_distance(lat1, lon1, lat2, lon2)

    # Straight-line distance is multiplied by a road-distance factor.
    estimated_road_distance = distance * 1.3

    duration = math.ceil(
        (estimated_road_distance / AVERAGE_SPEED_KMPH) * 60
    )

    fare = (
        BASE_FARE
        + estimated_road_distance * PER_KM_RATE
        + duration * PER_MINUTE_RATE
    )

    return {
        "distance_km": round(estimated_road_distance, 2),
        "estimated_duration_min": duration,
        "estimated_fare": round(max(fare, MINIMUM_FARE), 2)
    }
