
from fastapi import WebSocket
from typing import Dict, Set
import asyncio


class ConnectionManager:

    def __init__(self):
        self.connections: Dict[int, Set[WebSocket]] = {}
        self.lock = asyncio.Lock()

    async def connect(self, ride_id: int, websocket: WebSocket):
        await websocket.accept()

        async with self.lock:
            self.connections.setdefault(
                ride_id, set()
            ).add(websocket)

    async def disconnect(self, ride_id: int, websocket: WebSocket):
        async with self.lock:
            connections = self.connections.get(ride_id)

            if connections:
                connections.discard(websocket)

                if not connections:
                    self.connections.pop(ride_id, None)

    async def broadcast(self, ride_id: int, data: dict):
        async with self.lock:
            clients = list(
                self.connections.get(ride_id, set())
            )

        disconnected = []

        for websocket in clients:
            try:
                await websocket.send_json(data)
            except Exception:
                disconnected.append(websocket)

        for websocket in disconnected:
            await self.disconnect(ride_id, websocket)


manager = ConnectionManager()
