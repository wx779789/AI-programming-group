import hashlib
import hmac
import secrets
from dataclasses import dataclass

from argon2 import PasswordHasher, Type
from argon2.exceptions import VerificationError
from fastapi import HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from .models import Control, Share, Challenge, Audit, SessionRecord, User, Throttle, now

hasher = PasswordHasher(type=Type.ID, time_cost=3, memory_cost=65536, parallelism=2)
dummy = hasher.hash(secrets.token_urlsafe(32))


def verify(stored: str, password: str):
    try:
        return hasher.verify(stored, password)
    except VerificationError:
        return False


def digest(req: Request, purpose: str, value: str):
    secret = req.app.state.settings.session_secret.get_secret_value().encode()
    return hmac.new(secret, (purpose + ":" + value).encode(), hashlib.sha256).hexdigest()


def limit(req: Request, action: str, key: str, maximum: int, seconds=600):
    # 独立提交尝试次数。认证失败回滚时也不能撤销限流，数据库原子递增支持多进程。
    slot = now() // seconds
    bucket = digest(req, f"limit:{slot}:{action}", key)
    with req.app.state.engine.begin() as conn:
        row = dict(bucket=bucket, hits=1, expires_at=(slot + 1) * seconds)
        change = dict(hits=Throttle.hits + 1)
        if conn.dialect.name == "mysql":
            stmt = mysql_insert(Throttle).values(**row).on_duplicate_key_update(**change)
        else:
            stmt = sqlite_insert(Throttle).values(**row).on_conflict_do_update(
                index_elements=["bucket"], set_=change)
        conn.execute(stmt)
        hits = conn.scalar(select(Throttle.hits).where(Throttle.bucket == bucket))
    if hits > maximum:
        raise HTTPException(429, "操作过于频繁，请稍后再试", headers={
            "Retry-After": str(max(1, (slot + 1) * seconds - now()))})


def ip_limit(req: Request, action: str, maximum: int):
    limit(req, action + ":ip", req.client.host if req.client else "local", maximum)


def check_origin(req: Request):
    settings = req.app.state.settings
    if req.headers.get("origin") not in settings.allowed_origins.split(",") or \
            req.headers.get("x-world-request") != "1":
        raise HTTPException(403, "请从本站的账户页面操作")


def audit(db: Session, user: User, event: str):
    db.add(Audit(user_id=user.id, event=event))


def issue(db: Session, req: Request, response: Response, user: User, remember: bool):
    check_active(db,user)
    cfg = req.app.state.settings
    token = secrets.token_urlsafe(32)
    lifetime = 30 * 86400 if remember else 12 * 3600
    agent = req.headers.get("user-agent", "")
    device = next((name for marker, name in [
        ("Edg/", "Edge"), ("Firefox/", "Firefox"), ("Chrome/", "Chrome"),
        ("Safari/", "Safari")] if marker in agent), "其他浏览器")
    # 同一浏览器更换账号时，旧会话也立即作废。
    old = req.cookies.get(cfg.cookie)
    if old:
        db.execute(delete(SessionRecord).where(SessionRecord.token_digest == digest(req, "sid", old)))
    record = SessionRecord(user_id=user.id, token_digest=digest(req, "sid", token),
                           expires_at=now() + lifetime, device=device)
    db.add(record)
    user.last_login = now()
    db.flush()
    response.set_cookie(cfg.cookie, token, max_age=lifetime if remember else None, path="/",
                        secure=cfg.secure_cookie, httponly=True, samesite="lax")
    return Identity(user, record, digest(req, "csrf", token))


def forget(req: Request, response: Response):
    cfg = req.app.state.settings
    response.delete_cookie(cfg.cookie, path="/", secure=cfg.secure_cookie,
                           httponly=True, samesite="lax")


@dataclass
class Identity:
    user: User
    session: SessionRecord
    csrf: str


def identify(req: Request, db: Session):
    token = req.cookies.get(req.app.state.settings.cookie, "")
    key = digest(req, "sid", token)
    owner = db.scalar(select(SessionRecord.user_id).where(SessionRecord.token_digest == key))
    if not owner:
        raise HTTPException(401, "请先登录")
    # 改密或撤销后，等待行锁的写入还要重新检查这条会话。
    stmt = select(User).where(User.id == owner)
    if req.method != "GET":
        stmt = stmt.with_for_update()
    user = db.scalar(stmt)
    record = db.scalar(select(SessionRecord).where(
        SessionRecord.token_digest == key, SessionRecord.expires_at > now()))
    if not record or not user:
        raise HTTPException(401, "登录已失效")
    check_active(db,user)
    csrf = digest(req, "csrf", token)
    if req.method != "GET":
        check_origin(req)
        if not secrets.compare_digest(req.headers.get("x-csrf-token", "").encode(), csrf.encode()):
            raise HTTPException(403, "会话已变化，请刷新页面")
    return Identity(user, record, csrf)


def check_active(db, user):
    state = db.get(Control,user.id)
    if state and state.suspended:
        raise HTTPException(403,"账户暂停使用")


def cleanup(db: Session):
    db.execute(delete(Challenge).where(Challenge.expires <= now()))
    db.execute(delete(Share).where(Share.expires <= now()))
    db.execute(delete(Throttle).where(Throttle.expires_at <= now()))
    db.execute(delete(SessionRecord).where(SessionRecord.expires_at <= now()))
    db.execute(delete(Audit).where(Audit.created_at < now() - 30 * 86400))
