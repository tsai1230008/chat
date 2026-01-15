from fastapi import FastAPI, WebSocket, UploadFile, File
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from datetime import datetime
import os
import uuid

from database import Base, engine, SessionLocal
from models import User, Message, MessageRead
from chat import manager
from auth import hash_password, verify_password
from fastapi import HTTPException
from starlette.websockets import WebSocketDisconnect
from urllib.parse import quote

# =====================
# App init
# =====================
app = FastAPI()

Base.metadata.create_all(bind=engine)

# =====================
# Static / Uploads
# =====================
UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

app.mount("/files", StaticFiles(directory=UPLOAD_DIR), name="files")
app.mount("/static", StaticFiles(directory="frontend"), name="static")


# =====================
# Home page
# =====================
@app.get("/")
def root():
    return FileResponse("frontend/index.html")


# =====================
# File upload
# =====================
ALLOWED_EXT = {
    ".png", ".jpg", ".jpeg",
    ".pdf", ".zip", ".csv", ".py", ".ipynb"
}

@app.post("/upload")
async def upload(file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename)[1].lower()

    if ext not in ALLOWED_EXT:
        return {"error": "file type not allowed"}

    uid = str(uuid.uuid4())
    save_name = uid + ext
    path = os.path.join(UPLOAD_DIR, save_name)

    with open(path, "wb") as f:
        f.write(await file.read())

    file_type = "image" if ext in {".png", ".jpg", ".jpeg"} else "file"

    return {
        "filename": file.filename,
        "url": f"/files/{save_name}",
        "download_url": f"/download/{save_name}",
        "file_type": file_type
    }


# =====================
# 載入歷史訊息
# =====================
@app.get("/history/{room_id}")
def get_history(room_id: str):
    db = SessionLocal()
    
    messages = db.query(Message).filter(
        Message.room_id == room_id
    ).order_by(Message.created_at.asc()).all()
    
    result = []
    for msg in messages:
        # 查詢已讀名單
        reads = db.query(MessageRead).filter(
            MessageRead.message_id == msg.id
        ).all()
        
        result.append({
            "type": "message",
            "id": msg.id,
            "room_id": msg.room_id,
            "sender": msg.sender,
            "content": msg.content,
            "file_url": msg.file_url,
            "filename": msg.file_url.split('/')[-1] if msg.file_url else None,
            "time": msg.created_at.strftime("%H:%M:%S"),
            "read_by": [r.username for r in reads]
        })
    
    db.close()
    return result


# =====================
# WebSocket chat
# =====================
@app.websocket("/ws/{username}")
async def ws_chat(ws: WebSocket, username: str):
    await manager.connect(username, ws)
    db = SessionLocal()

    try:
        while True:
            data = await ws.receive_json()

            # 發送訊息
            if data["type"] == "message":
                msg = Message(
                    room_id=data["room_id"],
                    sender=username,
                    content=data.get("content"),
                    file_url=data.get("file_url")
                )
                db.add(msg)
                db.commit()
                db.refresh(msg)

                data_out = {
                    "type": "message",
                    "id": msg.id,
                    "room_id": msg.room_id,
                    "sender": msg.sender,
                    "content": msg.content,
                    "file_url": msg.file_url,
                    "filename": data.get("filename"),
                    "time": msg.created_at.strftime("%H:%M:%S"),
                    "read_by": []
                }
                await manager.broadcast(data_out)

            # 已讀回報
            elif data["type"] == "read":
                db.add(MessageRead(
                    message_id=data["message_id"],
                    username=username
                ))
                db.commit()

                await manager.broadcast({
                    "type": "read",
                    "message_id": data["message_id"],
                    "username": username
                })

    except WebSocketDisconnect:
        manager.disconnect(username)
    finally:
        db.close()


# =====================
# Download file
# =====================
@app.get("/download/{filename}")
def download_file(filename: str):
    file_path = os.path.join(UPLOAD_DIR, filename)

    if not os.path.exists(file_path):
        return {"error": "file not found"}

    # 強制下載
    return FileResponse(
        path=file_path,
        filename=filename,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"
        }
    )


# =====================
# Auth
# =====================
@app.post("/register")
def register(username: str, password: str):
    db = SessionLocal()

    if db.query(User).filter(User.username == username).first():
        db.close()
        raise HTTPException(status_code=400, detail="使用者已存在")

    user = User(
        username=username,
        password=hash_password(password)
    )
    db.add(user)
    db.commit()
    db.close()

    return {"ok": True}


@app.post("/login")
def login(username: str, password: str):
    db = SessionLocal()

    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(password, user.password):
        db.close()
        raise HTTPException(status_code=401, detail="帳號或密碼錯誤")

    db.close()
    return {"ok": True}