
import asyncio
import json
from aiokafka import AIOKafkaConsumer

async def consume_ride_events():
    consumer = AIOKafkaConsumer(
        "ride-events",
        bootstrap_servers="localhost:19092",
        group_id="rideflow-consumer-group",
        auto_offset_reset="earliest",
        enable_auto_commit=True
    )

    await consumer.start()

    try:
        async for message in consumer:
            event = json.loads(message.value.decode("utf-8"))
            print("Received Ride Event:", event)

            if event["event_type"] == "ride_booked":
                print(f"New ride booked: {event['ride_id']}")

            elif event["event_type"] == "ride_completed":
                print(f"Ride completed: {event['ride_id']}")

            elif event["event_type"] == "ride_cancelled":
                print(f"Ride cancelled: {event['ride_id']}")

    finally:
        await consumer.stop()

if __name__ == "__main__":
    asyncio.run(consume_ride_events())
