from typing import Dict
from fastapi import WebSocket

class ConnectionManager:
    def __init__(self):
        self.active: Dict[str, WebSocket] = {}

    async def connect(self, username: str, ws: WebSocket):
        await ws.accept()
        self.active[username] = ws
        await self.broadcast_users()

    def disconnect(self, username: str):
        if username in self.active:
            del self.active[username]
        # 斷線後也要更新清單
        # 注意：disconnect 是 sync，所以要用 create_task
        import asyncio
        asyncio.create_task(self.broadcast_users())

    async def broadcast(self, data: dict):
        for ws in self.active.values():
            await ws.send_json(data)

    async def broadcast_users(self):
        users = list(self.active.keys())
        for ws in self.active.values():
            await ws.send_json({
                "type": "users",
                "users": users
            })

manager = ConnectionManager()
