let ws = null;
let username = null;
let currentRoom = "group";
let unreadCounts = {}; // 各聊天室的未讀數
let messages = {}; // 儲存所有訊息 {room_id: [{msg}, ...]}

/* =========================
   DOM 元素
   ========================= */
const loginDiv = document.getElementById("login");
const appDiv   = document.getElementById("app");
const chatBox  = document.getElementById("chat");
const chatHeader = document.getElementById("chat-header");
const currentUserDiv = document.getElementById("current-user");

const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const msgInput      = document.getElementById("msg");

if (!loginDiv || !appDiv || !usernameInput || !passwordInput) {
  alert("HTML 結構錯誤：找不到必要的 DOM 元素");
  throw new Error("DOM missing");
}

/* =========================
   訊息通知（瀏覽器內通知）
   ========================= */
function showNotification(sender, message, roomId) {
  // 只在非當前聊天室時提示
  if (roomId === currentRoom || document.hasFocus()) {
    return;
  }

  // 播放提示音
  playNotificationSound();
  
  // 顯示瀏覽器內通知條
  showInAppNotification(sender, message, roomId);
  
  // 閃爍視窗標題
  flashWindowTitle(sender);
}

/* 播放提示音 */
function playNotificationSound() {
  try {
    const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZUQ0PVKzn77BdGAg+ltzy0H4pBSl+zO/bljkID1Gs5O+uXBgIPJPY8tGAKwUme8rx3I4+CQ5PqOPyvmMcBjiP1/PMeSgFJHfH8N2RQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZUQ0PVKzn77BdGAg+ltzy0H4pBSl+zO/bljkID1Gs5O+uXBgIPJPY8tGAKwUme8rx3I4+');
    audio.volume = 0.3;
    audio.play().catch(() => {}); // 忽略錯誤
  } catch (e) {
    console.log("Audio not supported");
  }
}

/* 瀏覽器內通知條 */
function showInAppNotification(sender, message, roomId) {
  // 移除舊的通知
  const oldNotif = document.getElementById('in-app-notification');
  if (oldNotif) oldNotif.remove();
  
  // 建立新通知
  const notifBar = document.createElement('div');
  notifBar.id = 'in-app-notification';
  notifBar.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #667eea;
    color: white;
    padding: 15px 20px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    z-index: 10000;
    cursor: pointer;
    max-width: 300px;
    animation: slideIn 0.3s ease-out;
  `;
  
  notifBar.innerHTML = `
    <div style="font-weight: bold; margin-bottom: 5px;">${sender} 傳來訊息</div>
    <div style="font-size: 14px; opacity: 0.9;">${message.substring(0, 50)}${message.length > 50 ? '...' : ''}</div>
  `;
  
  // 點擊通知切換聊天室
  notifBar.onclick = () => {
    switchRoom(roomId);
    notifBar.remove();
  };
  
  document.body.appendChild(notifBar);
  
  // 添加CSS動畫
  if (!document.getElementById('notif-animation')) {
    const style = document.createElement('style');
    style.id = 'notif-animation';
    style.textContent = `
      @keyframes slideIn {
        from { transform: translateX(400px); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
      }
      @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(400px); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
  }
  
  // 3秒後自動消失
  setTimeout(() => {
    if (notifBar.parentNode) {
      notifBar.style.animation = 'slideOut 0.3s ease-in';
      setTimeout(() => notifBar.remove(), 300);
    }
  }, 3000);
}

/* 閃爍視窗標題 */
let originalTitle = "內部通訊系統";
let titleFlashInterval = null;

function flashWindowTitle(sender) {
  if (titleFlashInterval) return; // 已在閃爍中
  
  let flash = true;
  titleFlashInterval = setInterval(() => {
    document.title = flash ? `💬 ${sender} 傳來訊息` : originalTitle;
    flash = !flash;
  }, 1000);
  
  // 10秒後停止閃爍
  setTimeout(() => {
    clearInterval(titleFlashInterval);
    titleFlashInterval = null;
    document.title = originalTitle;
  }, 10000);
  
  // 視窗獲得焦點時停止閃爍
  const stopFlash = () => {
    if (titleFlashInterval) {
      clearInterval(titleFlashInterval);
      titleFlashInterval = null;
      document.title = originalTitle;
    }
  };
  window.addEventListener('focus', stopFlash, { once: true });
}

/* =========================
   登入 / 註冊
   ========================= */
function login() {
  event?.preventDefault?.();
  const u = usernameInput.value.trim();
  const p = passwordInput.value.trim();

  if (!u || !p) {
    alert("請輸入帳號與密碼");
    return;
  }

  fetch(`/login?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}`, {
    method: "POST"
  })
    .then(r => {
      if (!r.ok) throw new Error("login failed");
      return r.json();
    })
    .then(() => {
      console.log("[LOGIN OK]", u);
      username = u;
      currentUserDiv.textContent = `👤 ${username}`;

      loginDiv.classList.add("hidden");
      appDiv.classList.remove("hidden");

      connectWS();
      loadHistory(currentRoom);
    })
    .catch(() => {
      alert("登入失敗，帳號或密碼錯誤");
    });
}

function register() {
  const u = usernameInput.value.trim();
  const p = passwordInput.value.trim();

  if (!u || !p) {
    alert("請輸入帳號與密碼");
    return;
  }

  fetch(`/register?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}`, {
    method: "POST"
  })
    .then(r => {
      if (!r.ok) throw new Error("register failed");
      return r.json();
    })
    .then(() => {
      alert("註冊成功，請登入");
    })
    .catch(() => {
      alert("註冊失敗（帳號可能已存在）");
    });
}

/* =========================
   WebSocket
   ========================= */
function connectWS() {
  if (ws && ws.readyState === WebSocket.OPEN) {
    console.warn("WebSocket already connected");
    return;
  }

  console.log("[WS CONNECT]", username);
  ws = new WebSocket(`ws://192.168.33.59:2486/ws/${username}`);

  ws.onopen = () => {
    console.log("[WS OPEN]");
  };

  ws.onmessage = e => {
    const d = JSON.parse(e.data);
    console.log("[WS MESSAGE]", d);

    if (d.type === "users") {
      updateUsers(d.users);
    } else if (d.type === "message") {
      handleNewMessage(d);
    } else if (d.type === "read") {
      handleReadReceipt(d);
    }
  };

  ws.onerror = err => {
    console.error("[WS ERROR]", err);
  };

  ws.onclose = () => {
    console.warn("[WS CLOSED]");
    ws = null;
    alert("WebSocket 連線中斷，請重新登入");
    location.reload();
  };
}

/* =========================
   載入歷史訊息
   ========================= */
function loadHistory(room) {
  chatBox.innerHTML = '<div class="loading">載入中...</div>';
  
  fetch(`/history/${encodeURIComponent(room)}`)
    .then(r => r.json())
    .then(msgs => {
      console.log("[HISTORY]", room, msgs.length, "messages");
      messages[room] = msgs;
      chatBox.innerHTML = "";
      msgs.forEach(msg => renderMessage(msg, false));
      
      // 載入完成後自動捲到最下面
      setTimeout(() => {
        chatBox.scrollTop = chatBox.scrollHeight;
      }, 100);
      
      // 標記已讀
      msgs.forEach(msg => {
        if (msg.sender !== username && !msg.read_by.includes(username)) {
          sendReadReceipt(msg.id);
        }
      });
    })
    .catch(err => {
      console.error("[HISTORY ERROR]", err);
      chatBox.innerHTML = '<div class="loading">載入失敗</div>';
    });
}

/* =========================
   處理新訊息
   ========================= */
function handleNewMessage(msg) {
  // 儲存訊息
  if (!messages[msg.room_id]) messages[msg.room_id] = [];
  messages[msg.room_id].push(msg);

  // 如果是當前聊天室，顯示訊息
  if (msg.room_id === currentRoom) {
    renderMessage(msg, true);
    
    // 如果不是自己發的，標記已讀
    if (msg.sender !== username) {
      sendReadReceipt(msg.id);
    }
  } else {
    // 不是當前聊天室，增加未讀數
    if (msg.sender !== username) {
      unreadCounts[msg.room_id] = (unreadCounts[msg.room_id] || 0) + 1;
      updateUnreadBadge(msg.room_id);
      
      // 顯示通知
      showNotification(msg.sender, msg.content || '[檔案]', msg.room_id);
    }
  }
}

/* =========================
   處理已讀回條
   ========================= */
function handleReadReceipt(data) {
  const { message_id, username: reader } = data;
  
  // 更新訊息的已讀狀態
  Object.keys(messages).forEach(roomId => {
    messages[roomId].forEach(msg => {
      if (msg.id === message_id) {
        if (!msg.read_by) msg.read_by = [];
        if (!msg.read_by.includes(reader)) {
          msg.read_by.push(reader);
        }
        
        // 如果在當前聊天室，更新顯示
        if (roomId === currentRoom) {
          updateMessageReadStatus(msg);
        }
      }
    });
  });
}

/* =========================
   更新訊息已讀狀態顯示
   ========================= */
function updateMessageReadStatus(msg) {
  const readDiv = document.querySelector(`[data-msg-id="${msg.id}"] .message-read`);
  if (readDiv && msg.sender === username) {
    const others = msg.read_by.filter(u => u !== username);
    if (others.length > 0) {
      readDiv.textContent = `已讀 ${others.length}`;
    }
  }
}

/* =========================
   發送已讀回條
   ========================= */
function sendReadReceipt(messageId) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: "read",
      message_id: messageId
    }));
  }
}

/* =========================
   聊天室切換
   ========================= */
function switchRoom(room) {
  currentRoom = room;
  
  // 更新標題
  if (room === "group") {
    chatHeader.textContent = "📢 群組聊天";
  } else {
    const otherUser = room.replace("dm:", "").split(":").find(u => u !== username);
    chatHeader.textContent = `💬 ${otherUser}`;
  }
  
  // 清除未讀
  unreadCounts[room] = 0;
  updateUnreadBadge(room);
  
  // 更新側邊欄active狀態
  document.querySelectorAll(".room-item").forEach(item => {
    item.classList.remove("active");
  });
  document.querySelector(`[data-room="${room}"]`)?.classList.add("active");
  
  // 載入歷史訊息
  loadHistory(room);
  
  console.log("[SWITCH ROOM]", room);
}

/* =========================
   更新未讀徽章
   ========================= */
function updateUnreadBadge(room) {
  const badge = document.querySelector(`[data-unread="${room}"]`);
  if (!badge) return;
  
  const count = unreadCounts[room] || 0;
  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

/* =========================
   發送訊息
   ========================= */
function send() {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    alert("尚未連線 WebSocket");
    return;
  }

  const text = msgInput.value.trim();
  if (!text) return;

  ws.send(JSON.stringify({
    type: "message",
    room_id: currentRoom,
    content: text
  }));

  msgInput.value = "";
}

/* =========================
   檔案上傳
   ========================= */
function handleFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;

  const allowedExt = ['.zip', '.jpg', '.jpeg', '.png', '.py', '.ipynb'];
  const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
  
  if (!allowedExt.includes(ext)) {
    alert("不支援的檔案類型！\n僅支援：" + allowedExt.join(', '));
    event.target.value = '';
    return;
  }

  console.log("[FILE UPLOAD]", file.name);

  const formData = new FormData();
  formData.append("file", file);

  fetch("/upload", {
    method: "POST",
    body: formData
  })
    .then(r => r.json())
    .then(data => {
      if (data.error) {
        alert("上傳失敗：" + data.error);
        return;
      }

      console.log("[FILE UPLOADED]", data);

      // 發送檔案訊息
      ws.send(JSON.stringify({
        type: "message",
        room_id: currentRoom,
        content: `[檔案] ${data.filename}`,
        file_url: data.url,
        filename: data.filename
      }));

      event.target.value = '';
    })
    .catch(err => {
      console.error("[UPLOAD ERROR]", err);
      alert("上傳失敗");
      event.target.value = '';
    });
}

/* =========================
   渲染訊息
   ========================= */
function renderMessage(msg, scrollToBottom = true) {
  const div = document.createElement("div");
  div.className = `message ${msg.sender === username ? 'mine' : 'other'}`;
  div.setAttribute('data-msg-id', msg.id);

  // 訊息發送者
  if (msg.sender !== username) {
    const senderDiv = document.createElement("div");
    senderDiv.className = "message-sender";
    senderDiv.textContent = msg.sender;
    div.appendChild(senderDiv);
  }

  // 訊息內容
  const contentDiv = document.createElement("div");
  contentDiv.className = "message-content";

  // 檢查是否有檔案
  if (msg.file_url) {
    const ext = msg.file_url.substring(msg.file_url.lastIndexOf('.')).toLowerCase();
    
    // 圖片直接顯示
    if (['.jpg', '.jpeg', '.png'].includes(ext)) {
      const img = document.createElement("img");
      img.src = msg.file_url;
      img.className = "message-image";
      img.onclick = () => window.open(msg.file_url, '_blank');
      contentDiv.appendChild(img);
      
      if (msg.content && msg.content !== `[檔案] ${msg.filename}`) {
        const text = document.createElement("div");
        text.textContent = msg.content;
        text.style.marginTop = "8px";
        contentDiv.appendChild(text);
      }
    } else {
      // 其他檔案顯示下載連結
      const fileDiv = document.createElement("div");
      fileDiv.className = "message-file";
      
      const icon = document.createElement("div");
      icon.className = "message-file-icon";
      icon.textContent = getFileIcon(ext);
      
      const info = document.createElement("div");
      info.className = "message-file-info";
      
      const name = document.createElement("div");
      name.className = "message-file-name";
      name.textContent = msg.filename || msg.file_url.split('/').pop();
      
      const link = document.createElement("a");
      link.href = msg.file_url.replace('/files/', '/download/');
      link.className = "message-file-action";
      link.textContent = "下載";
      link.download = true;
      
      info.appendChild(name);
      info.appendChild(link);
      fileDiv.appendChild(icon);
      fileDiv.appendChild(info);
      contentDiv.appendChild(fileDiv);
    }
  } else {
    // 純文字訊息
    contentDiv.textContent = msg.content;
  }

  div.appendChild(contentDiv);

  // 時間
  const timeDiv = document.createElement("div");
  timeDiv.className = "message-time";
  timeDiv.textContent = msg.time;
  div.appendChild(timeDiv);

  // 已讀狀態（只顯示自己發的）
  if (msg.sender === username) {
    const readDiv = document.createElement("div");
    readDiv.className = "message-read";
    const others = msg.read_by?.filter(u => u !== username) || [];
    if (others.length > 0) {
      readDiv.textContent = `已讀 ${others.length}`;
    }
    div.appendChild(readDiv);
  }

  chatBox.appendChild(div);
  
  if (scrollToBottom) {
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

/* =========================
   取得檔案圖示
   ========================= */
function getFileIcon(ext) {
  const icons = {
    '.zip': '📦',
    '.py': '🐍',
    '.ipynb': '📓',
    '.pdf': '📄',
    '.csv': '📊'
  };
  return icons[ext] || '📎';
}

/* =========================
   私聊使用者清單
   ========================= */
function updateUsers(users) {
  const box = document.getElementById("users");
  if (!box) return;

  console.log("[UPDATE USERS]", users);
  box.innerHTML = "";

  users
    .filter(u => u !== username)
    .forEach(u => {
      const roomId = `dm:${[username, u].sort().join(':')}`;
      
      const div = document.createElement("div");
      div.className = "room-item";
      div.setAttribute('data-room', roomId);
      
      const nameSpan = document.createElement("span");
      nameSpan.textContent = `💬 ${u}`;
      
      const badge = document.createElement("span");
      badge.className = "unread-badge hidden";
      badge.setAttribute('data-unread', roomId);
      badge.textContent = "0";
      
      div.appendChild(nameSpan);
      div.appendChild(badge);
      
      div.onclick = () => switchRoom(roomId);
      box.appendChild(div);
    });
}

/* =========================
   Enter 送出
   ========================= */
if (msgInput) {
  msgInput.addEventListener("keydown", e => {
    if (e.key === "Enter") send();
  });
}

/* =========================
   剪貼簿貼上圖片
   ========================= */
// 監聽整個文件的貼上事件
document.addEventListener("paste", async (e) => {
  // 只在聊天畫面且輸入框有焦點時處理
  if (appDiv.classList.contains("hidden")) return;
  
  const items = e.clipboardData?.items;
  if (!items) return;
  
  // 尋找圖片
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    
    if (item.type.indexOf("image") !== -1) {
      e.preventDefault(); // 防止預設貼上行為
      
      const blob = item.getAsFile();
      if (!blob) continue;
      
      console.log("[PASTE IMAGE]", blob.type, blob.size);
      
      // 顯示上傳提示
      const originalPlaceholder = msgInput.placeholder;
      msgInput.placeholder = "📤 正在上傳圖片...";
      msgInput.disabled = true;
      
      try {
        // 建立 FormData 上傳
        const formData = new FormData();
        formData.append("file", blob, `paste-${Date.now()}.png`);
        
        const response = await fetch("/upload", {
          method: "POST",
          body: formData
        });
        
        const data = await response.json();
        
        if (data.error) {
          alert("上傳失敗：" + data.error);
          return;
        }
        
        console.log("[IMAGE UPLOADED]", data);
        
        // 發送圖片訊息
        ws.send(JSON.stringify({
          type: "message",
          room_id: currentRoom,
          content: msgInput.value.trim() || "[圖片]",
          file_url: data.url,
          filename: data.filename
        }));
        
        // 清空輸入框
        msgInput.value = "";
        
      } catch (err) {
        console.error("[UPLOAD ERROR]", err);
        alert("上傳失敗");
      } finally {
        msgInput.placeholder = originalPlaceholder;
        msgInput.disabled = false;
        msgInput.focus();
      }
      
      break; // 只處理第一張圖片
    }
  }
});

/* =========================
   登入畫面 Enter 登入
   ========================= */
if (usernameInput) {
  usernameInput.addEventListener("keydown", e => {
    if (e.key === "Enter") login();
  });
}

if (passwordInput) {
  passwordInput.addEventListener("keydown", e => {
    if (e.key === "Enter") login();
  });
}

console.log("app.js 載入完成");