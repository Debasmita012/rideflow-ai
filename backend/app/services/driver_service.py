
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
