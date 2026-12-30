
import redis

from app.core.config import settings

redis_client = redis.Redis.from_url(
    settings.REDIS_URL,
    decode_responses=True
)

DRIVER_GEO_KEY = "rideflow:drivers:locations"
DRIVER_ONLINE_KEY = "rideflow:drivers:online"


def set_driver_online(
    driver_id: int,
    latitude: float,
    longitude: float
):
    driver_id = str(driver_id)

    redis_client.geoadd(
        DRIVER_GEO_KEY,
        (longitude, latitude, driver_id)
    )

    redis_client.sadd(DRIVER_ONLINE_KEY, driver_id)

    redis_client.setex(
        f"rideflow:driver:{driver_id}:last_seen",
        60,
        "online"
    )

    return True


def update_driver_location(
    driver_id: int,
    latitude: float,
    longitude: float
):
    driver_id = str(driver_id)

    if not redis_client.sismember(
        DRIVER_ONLINE_KEY,
        driver_id
    ):
        raise ValueError("Driver is offline")

    redis_client.geoadd(
        DRIVER_GEO_KEY,
        (longitude, latitude, driver_id)
    )

    redis_client.setex(
        f"rideflow:driver:{driver_id}:last_seen",
        60,
        "online"
    )

    return True


def set_driver_offline(driver_id: int):
    driver_id = str(driver_id)

    redis_client.srem(DRIVER_ONLINE_KEY, driver_id)
    redis_client.zrem(DRIVER_GEO_KEY, driver_id)
    redis_client.delete(
        f"rideflow:driver:{driver_id}:last_seen"
    )

    return True


def is_driver_online(driver_id: int) -> bool:
    driver_key = str(driver_id)

    online = bool(
        redis_client.sismember(DRIVER_ONLINE_KEY, driver_key)
    )
    heartbeat = bool(
        redis_client.exists(f"rideflow:driver:{driver_key}:last_seen")
    )

    return online and heartbeat


def get_driver_location(driver_id: int) -> tuple[float, float] | None:
    driver_key = str(driver_id)
    positions = redis_client.geopos(DRIVER_GEO_KEY, driver_key)

    if not positions or positions[0] is None:
        return None

    longitude, latitude = positions[0]
    return float(latitude), float(longitude)


def count_online_drivers() -> int:
    members = redis_client.smembers(DRIVER_ONLINE_KEY)
    count = 0

    for driver_id in members:
        if redis_client.exists(f"rideflow:driver:{driver_id}:last_seen"):
            count += 1

    return count


def find_nearby_drivers(
    latitude: float,
    longitude: float,
    radius_km: float = 5
):
    results = redis_client.geosearch(
        DRIVER_GEO_KEY,
        longitude=longitude,
        latitude=latitude,
        radius=radius_km,
        unit="km",
        withdist=True,
        withcoord=True
    )

    nearby = []

    for result in results:
        driver_id, distance, coordinates = result

        is_online = redis_client.sismember(
            DRIVER_ONLINE_KEY,
            driver_id
        )

        last_seen = redis_client.exists(
            f"rideflow:driver:{driver_id}:last_seen"
        )

        if is_online and last_seen:
            nearby.append({
                "driver_id": int(driver_id),
                "distance_km": round(float(distance), 2),
                "longitude": coordinates[0],
                "latitude": coordinates[1]
            })

    nearby.sort(key=lambda driver: driver["distance_km"])

    return nearby
