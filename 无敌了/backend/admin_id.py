"""在受信任的本机终端查询一个已注册账户的管理员配置值，不自动赋权。"""
import sys
from sqlalchemy import select
from app.config import connect,Settings
from app.models import User

if len(sys.argv)!=2:
    raise SystemExit("用法 python admin_id.py 已注册用户名")
with connect(Settings().url).connect() as db:
    identifier=db.scalar(select(User.id).where(User.username==sys.argv[1]))
    if not identifier:
        raise SystemExit("账户不存在")
    print("ADMIN_IDS="+identifier)
