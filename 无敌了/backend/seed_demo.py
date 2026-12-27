"""仅向本机服务注册三个演示用户。随机密码和恢复码只写入权限受限的本地文件。"""
import json
import os
import secrets
from pathlib import Path

import httpx2

root = Path.home() / ".personal-world"
root.mkdir(mode=0o700, exist_ok=True)
batch = secrets.token_hex(3)
path = root / f"demo-{batch}.json"
origin = "http://127.0.0.1:8000"
rows = []
with open(path, "x", encoding="utf-8", opener=lambda p, flags: os.open(p, flags, 0o600)) as out:
    for tag in "abc":
        data = dict(username=f"demo_{tag}_{batch}", password=secrets.token_urlsafe(21))
        with httpx2.Client(base_url=origin + "/api/v1/", trust_env=False,
                           headers={"Origin": origin, "X-World-Request": "1"}) as api:
            response = api.post("auth/register", json=data)
            response.raise_for_status()
            result = response.json()
            rows.append(dict(**data, recovery_code=result["recovery_code"]))
            out.seek(0)
            json.dump(rows, out, ensure_ascii=False, indent=2)
            out.truncate()
            out.flush()
            api.headers["X-CSRF-Token"] = result["csrf"]
            api.patch("me", json={"nickname": "虚拟测试用户 " + tag.upper(), "version": 1}).raise_for_status()
            api.post("auth/logout").raise_for_status()
print("请私下查看本机演示凭据，切勿公开或上传：", path)
