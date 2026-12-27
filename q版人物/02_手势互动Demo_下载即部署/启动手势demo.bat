@echo off
cd /d "%~dp0"
echo 正在启动本地服务器 http://localhost:8123 ...
echo 浏览器打开后：键盘 1-7 切动作；点"开启摄像头"后可用手势（需联网）
start "" "http://localhost:8123/index.html"
python -m http.server 8123
pause
