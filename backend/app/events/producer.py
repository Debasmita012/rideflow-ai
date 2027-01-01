
import json
from aiokafka import AIOKafkaProducer

from app.core.config import settings

producer = None


async def start_producer():
    global producer

    # Kafka is optional during initial deployment.
    if not settings.KAFKA_BOOTSTRAP_SERVERS:
        print("Kafka is disabled. Continuing without Kafka.")
        return

    try:
        producer = AIOKafkaProducer(
            bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
            value_serializer=lambda value: json.dumps(value).encode("utf-8")
        )

        await producer.start()
        print("Kafka producer started successfully!")

    except Exception as exc:
        producer = None
        print(f"Kafka unavailable: {exc}")
        print("Continuing without Kafka.")


async def stop_producer():
    global producer

    if producer:
        await producer.stop()
        producer = None


async def publish_ride_event(
    event_type: str,
    ride_id: int,
    passenger_id: int
):
    if producer is None:
        print(f"Kafka unavailable. Skipping event: {event_type}")
        return None

    event = {
        "event_type": event_type,
        "ride_id": ride_id,
        "passenger_id": passenger_id
    }

    await producer.send_and_wait("ride-events", event)

    return event
