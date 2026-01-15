#!/bin/bash
# DEB 打包腳本

set -e

PACKAGE_NAME="chat-system"
VERSION="1.0.0"
ARCH="all"
BUILD_DIR="build/${PACKAGE_NAME}_${VERSION}_${ARCH}"

echo "🔨 開始建立 DEB 包..."

# 清理舊的 build
rm -rf build
mkdir -p "$BUILD_DIR"

# 建立目錄結構
mkdir -p "$BUILD_DIR/DEBIAN"
mkdir -p "$BUILD_DIR/opt/chat-system"
mkdir -p "$BUILD_DIR/usr/share/applications"
mkdir -p "$BUILD_DIR/usr/bin"
mkdir -p "$BUILD_DIR/lib/systemd/user"

echo "📁 複製檔案..."

# 複製程式檔案
cp -r main.py auth.py chat.py database.py models.py "$BUILD_DIR/opt/chat-system/"
cp -r frontend "$BUILD_DIR/opt/chat-system/"
cp desktop_notifier.py "$BUILD_DIR/opt/chat-system/"
cp requirements.txt "$BUILD_DIR/opt/chat-system/"

# 建立 control 檔案
cat > "$BUILD_DIR/DEBIAN/control" << EOF
Package: ${PACKAGE_NAME}
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: ${ARCH}
Depends: python3, python3-pip, libnotify-bin
Maintainer: Your Name <your.email@example.com>
Description: 內部通訊系統
 包含聊天功能和桌面通知監聽程式
 支援群組聊天、私聊、檔案傳送、剪貼簿貼上圖片和桌面通知
EOF

# 建立安裝後腳本
cat > "$BUILD_DIR/DEBIAN/postinst" << 'EOF'
#!/bin/bash
set -e

echo "🔧 正在安裝 Python 依賴..."
cd /opt/chat-system
pip3 install -r requirements.txt --break-system-packages 2>/dev/null || pip3 install -r requirements.txt

echo "🔐 設定檔案權限..."
chmod +x /opt/chat-system/desktop_notifier.py
chmod +x /usr/bin/chat-system
chmod +x /usr/bin/chat-notifier-setup

echo "✅ 安裝完成！"
echo ""
echo "使用方式："
echo "1. 設定通知帳號: chat-notifier-setup"
echo "2. 啟動伺服器: chat-system start"
echo "3. 開啟瀏覽器: http://localhost:8000"
echo ""
EOF

chmod 755 "$BUILD_DIR/DEBIAN/postinst"

# 建立卸載前腳本
cat > "$BUILD_DIR/DEBIAN/prerm" << 'EOF'
#!/bin/bash
set -e

# 停止服務
systemctl --user stop chat-server 2>/dev/null || true
systemctl --user stop chat-notifier 2>/dev/null || true
systemctl --user disable chat-server 2>/dev/null || true
systemctl --user disable chat-notifier 2>/dev/null || true

exit 0
EOF

chmod 755 "$BUILD_DIR/DEBIAN/prerm"

# 建立主程式啟動腳本
cat > "$BUILD_DIR/usr/bin/chat-system" << 'EOF'
#!/bin/bash
# 聊天系統控制腳本

WORK_DIR="/opt/chat-system"

case "$1" in
    start)
        echo "🚀 啟動聊天伺服器..."
        cd "$WORK_DIR"
        systemctl --user start chat-server
        systemctl --user start chat-notifier
        echo "✅ 伺服器已啟動: http://localhost:8000"
        ;;
    stop)
        echo "🛑 停止聊天伺服器..."
        systemctl --user stop chat-server
        systemctl --user stop chat-notifier
        echo "✅ 已停止"
        ;;
    restart)
        echo "🔄 重新啟動聊天伺服器..."
        systemctl --user restart chat-server
        systemctl --user restart chat-notifier
        echo "✅ 已重啟"
        ;;
    status)
        systemctl --user status chat-server
        systemctl --user status chat-notifier
        ;;
    enable)
        systemctl --user enable chat-server
        systemctl --user enable chat-notifier
        echo "✅ 已設定開機自動啟動"
        ;;
    disable)
        systemctl --user disable chat-server
        systemctl --user disable chat-notifier
        echo "✅ 已取消開機自動啟動"
        ;;
    *)
        echo "使用方式: chat-system {start|stop|restart|status|enable|disable}"
        exit 1
        ;;
esac
EOF

chmod 755 "$BUILD_DIR/usr/bin/chat-system"

# 建立通知設定工具
cat > "$BUILD_DIR/usr/bin/chat-notifier-setup" << 'EOF'
#!/bin/bash
# 通知設定工具

CONFIG_FILE="$HOME/.config/chat-system/notifier.conf"

echo "========================================"
echo "   桌面通知設定"
echo "========================================"
echo ""

# 建立設定目錄
mkdir -p "$(dirname "$CONFIG_FILE")"

# 讀取使用者名稱
read -p "請輸入你的聊天系統帳號: " username

if [ -z "$username" ]; then
    echo "❌ 帳號不能為空"
    exit 1
fi

# 儲存設定
echo "USERNAME=$username" > "$CONFIG_FILE"

echo ""
echo "✅ 設定完成！"
echo ""
echo "下一步："
echo "1. 啟動系統: chat-system start"
echo "2. 啟用開機自動啟動: chat-system enable"
echo ""
EOF

chmod 755 "$BUILD_DIR/usr/bin/chat-notifier-setup"

# 建立 systemd 服務（伺服器）
cat > "$BUILD_DIR/lib/systemd/user/chat-server.service" << EOF
[Unit]
Description=Chat System Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/chat-system
ExecStart=/usr/bin/python3 -m uvicorn main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
EOF

# 建立 systemd 服務（通知監聽）
cat > "$BUILD_DIR/lib/systemd/user/chat-notifier.service" << 'EOF'
[Unit]
Description=Chat Desktop Notifier
After=graphical-session.target

[Service]
Type=simple
WorkingDirectory=/opt/chat-system
ExecStartPre=/bin/bash -c 'if [ ! -f $HOME/.config/chat-system/notifier.conf ]; then echo "請先執行 chat-notifier-setup 設定帳號"; exit 1; fi'
ExecStart=/bin/bash -c 'source $HOME/.config/chat-system/notifier.conf && sed -i "s/MY_USERNAME = .*/MY_USERNAME = \"$USERNAME\"/" /opt/chat-system/desktop_notifier.py && /usr/bin/python3 /opt/chat-system/desktop_notifier.py'
Environment=DISPLAY=:0
Environment=DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF

# 建立桌面捷徑
cat > "$BUILD_DIR/usr/share/applications/chat-system.desktop" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=內部通訊系統
Comment=內部系統
Exec=xdg-open http://localhost:8000
Icon=internet-chat
Terminal=false
Categories=Network;InstantMessaging;
EOF

echo "📦 建立 DEB 包..."
dpkg-deb --build "$BUILD_DIR"

echo ""
echo "✅ 完成！"
echo ""
echo "安裝包位置: build/${PACKAGE_NAME}_${VERSION}_${ARCH}.deb"
echo ""
echo "安裝方式:"
echo "  sudo dpkg -i build/${PACKAGE_NAME}_${VERSION}_${ARCH}.deb"
echo ""
echo "功能清單:"
echo "  ✅ 群組聊天 & 私聊"
echo "  ✅ 檔案上傳 (.zip, .jpg, .png, .py, .ipynb)"
echo "  ✅ 剪貼簿貼上圖片 (Ctrl+V)"
echo "  ✅ 未讀訊息提示"
echo "  ✅ 桌面通知"
echo "  ✅ 圖片預覽"
echo "  ✅ 已讀回條"
echo "  ✅ Enter 登入"
echo "  ✅ 開機自動啟動"
echo ""