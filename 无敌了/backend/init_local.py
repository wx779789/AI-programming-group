"""为本机生成私有配置，重复运行保留原值。"""
import os
import secrets
from pathlib import Path

root = Path(__file__).resolve().parent
path = root / ".env"
if path.exists():
    print("保留现有 backend/.env")
else:
    template = (root / ".env.example").read_text("utf-8")
    for key in ["MYSQL_PASSWORD", "MYSQL_ROOT_PASSWORD", "SESSION_SECRET"]:
        template = template.replace(key + "=\n", key + "=" + secrets.token_hex(32) + "\n")
    with open(path, "x", encoding="utf-8", opener=lambda p, flags: os.open(p, flags, 0o600)) as f:
        f.write(template)
    print("已创建 backend/.env，仅供本机使用。")
