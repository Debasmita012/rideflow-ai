
import asyncio
import websockets
import json

TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyIiwiZXhwIjoxNzk4MTMzMTczfQ.Rnf2xcnbz06Z6ESZbWMVUnjMnMBGBycCPQgkDnSi8as"
RIDE_ID = 4

async def test_tracking():
    url = (
        f"ws://127.0.0.1:8000/ws/rides/{RIDE_ID}"
        f"?token={TOKEN}"
    )

    async with websockets.connect(url) as websocket:
        print("WebSocket connected. Waiting for updates...")

        while True:
            message = await websocket.recv()
            print("Received:", json.loads(message))

asyncio.run(test_tracking())
