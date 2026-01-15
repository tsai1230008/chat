#!/usr/bin/env python3
"""
桌面通知監聽程式
監聽資料庫的新訊息，使用 notify-send 推送到 Ubuntu 桌面
"""

import time
import subprocess
import os
import getpass
from sqlalchemy import create_engine, desc
from sqlalchemy.orm import sessionmaker
from datetime import datetime, timedelta

# 資料庫設定（與你的 database.py 相同）
DATABASE_URL = "sqlite:///./chat.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)

# 記錄已通知的訊息 ID
notified_message_ids = set()

# 自動抓取當前登入的系統使用者名稱
SYSTEM_USERNAME = getpass.getuser()
MY_USERNAME = os.environ.get("CHAT_USERNAME", SYSTEM_USERNAME)  # 優先使用環境變數，否則用系統帳號

def send_desktop_notification(sender, content, room_id):
    """發送桌面通知"""
    try:
        # 判斷是群組還是私聊
        if room_id == "group":
            title = f"💬 {sender} (群組聊天)"
        else:
            title = f"💬 {sender} (私訊)"
        
        # 截斷過長的訊息
        body = content[:100] + "..." if len(content) > 100 else content
        
        # 使用 notify-send 發送通知
        subprocess.run([
            "notify-send",
            "-u", "normal",  # 優先級：normal
            "-t", "5000",    # 顯示 5 秒
            "-i", "mail-unread",  # 圖示
            title,
            body
        ], check=True)
        
        print(f"[NOTIFIED] {sender}: {content[:30]}...")
        
    except Exception as e:
        print(f"[ERROR] 發送通知失敗: {e}")

def check_new_messages():
    """檢查新訊息"""
    db = SessionLocal()
    
    try:
        # 查詢最近 10 秒內的訊息
        time_threshold = datetime.utcnow() - timedelta(seconds=10)
        
        from models import Message
        
        new_messages = db.query(Message).filter(
            Message.created_at > time_threshold,
            Message.sender != MY_USERNAME  # 不通知自己發的訊息
        ).order_by(desc(Message.created_at)).all()
        
        for msg in new_messages:
            # 如果這則訊息還沒通知過
            if msg.id not in notified_message_ids:
                send_desktop_notification(
                    msg.sender,
                    msg.content or "[檔案]",
                    msg.room_id
                )
                notified_message_ids.add(msg.id)
        
    except Exception as e:
        print(f"[ERROR] 檢查訊息失敗: {e}")
    finally:
        db.close()

def main():
    """主程式"""
    print("=" * 50)
    print("🔔 桌面通知監聽程式已啟動")
    print(f"👤 系統使用者: {SYSTEM_USERNAME}")
    print(f"💬 聊天帳號: {MY_USERNAME}")
    print("=" * 50)
    
    if MY_USERNAME == SYSTEM_USERNAME:
        print("⚠️  提示：使用系統帳號作為聊天帳號")
        print("   如果聊天帳號不同，請設定環境變數：")
        print("   export CHAT_USERNAME='你的聊天帳號'")
        print()
    
    print("按 Ctrl+C 停止\n")
    
    try:
        while True:
            check_new_messages()
            time.sleep(2)  # 每 2 秒檢查一次
            
    except KeyboardInterrupt:
        print("\n\n🛑 監聽程式已停止")

if __name__ == "__main__":
    main()