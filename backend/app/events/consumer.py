
import asyncio
import json
from aiokafka import AIOKafkaConsumer

from app.core.config import settings


async def consume_ride_events():
    consumer = AIOKafkaConsumer(
        "ride-events",
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        group_id="rideflow-consumer-group",
        auto_offset_reset="earliest",
        enable_auto_commit=True
    )

    await consumer.start()

    try:
        async for message in consumer:
            event = json.loads(message.value.decode("utf-8"))
            print("Received Ride Event:", event)

            event_type = event.get("event_type")
            ride_id = event.get("ride_id")

            if event_type == "ride_booked":
                print(f"New ride booked: {ride_id}")

            elif event_type == "ride_assigned":
                print(f"Driver assigned for ride: {ride_id}")

            elif event_type == "ride_started":
                print(f"Ride started: {ride_id}")

            elif event_type == "ride_completed":
                print(f"Ride completed: {ride_id}")

            elif event_type == "ride_cancelled":
                print(f"Ride cancelled: {ride_id}")

            elif event_type == "sos_triggered":
                print(f"URGENT SOS triggered for ride: {ride_id}")

    finally:
        await consumer.stop()


if __name__ == "__main__":
    asyncio.run(consume_ride_events())
