
import json
from aiokafka import AIOKafkaProducer

producer = None

async def start_producer():
    global producer
    producer = AIOKafkaProducer(
        bootstrap_servers="localhost:19092",
        value_serializer=lambda value: json.dumps(value).encode("utf-8")
    )
    await producer.start()

async def stop_producer():
    global producer
    if producer:
        await producer.stop()
        producer = None

async def publish_ride_event(event_type: str, ride_id: int, passenger_id: int):
    if producer is None:
        raise RuntimeError("Kafka producer is not running")

    event = {
        "event_type": event_type,
        "ride_id": ride_id,
        "passenger_id": passenger_id
    }

    await producer.send_and_wait("ride-events", event)
    return event
