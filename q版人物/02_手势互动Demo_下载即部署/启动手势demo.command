#!/bin/zsh
# Q版男生 3D 人物 · 手势互动 Demo（macOS 启动器）
# 与 Windows 版 启动手势demo.bat 等价：起本地服务器并打开页面。
# 用法：把本文件放进 02_手势互动Demo_复制即用/ 文件夹，双击即可。
# 首次双击若被 macOS 拦截：右键 → 打开 → 打开；或在终端执行 chmod +x 启动手势demo.command

cd "$(dirname "$0")" || exit 1

PORT=8123
URL="http://localhost:${PORT}/index.html"

# 延迟 1 秒再开浏览器，等服务器起来
( sleep 1; open "$URL" ) &

echo "手势 Demo 已启动：$URL"
echo "键盘 1-7 切动作；点「开启摄像头」可用手势。关闭本窗口即停止服务器。"

if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
else
  echo "没找到 python3。请先安装 Python，或用任意静态服务器在当前目录起服务后打开 $URL"
  read -r "?按回车关闭…"
  exit 1
fi
