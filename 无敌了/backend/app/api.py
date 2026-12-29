import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr, StringConstraints
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import Avatar, Preferences, Privacy, Profile, Room, SessionRecord, User, now
from .security import (Identity, audit, check_origin, digest, dummy, forget, hasher,
                       identify, ip_limit, issue, limit, verify)

router = APIRouter(prefix="/api/v1")


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Name(Payload):
    username: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True,
                                               pattern=r"^[A-Za-z0-9_]{3,32}$")]


Password = Annotated[SecretStr, Field(min_length=15, max_length=128)]


class Login(Name):
    password: SecretStr = Field(min_length=1, max_length=128)
    remember: bool = False


class SignIn(Login):
    username: str = Field(min_length=3,max_length=96)


class Register(Login):
    password: Password


class Reset(Name):
    recovery_code: SecretStr = Field(min_length=1, max_length=128)
    new_password: Password


class Confirm(Payload):
    password: SecretStr = Field(min_length=1, max_length=128)


class Change(Confirm):
    new_password: Password


class Edit(Payload):
    nickname: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)]
    version: int = Field(ge=1, le=2147483646)


def transaction(req: Request):
    with Session(req.app.state.engine, expire_on_commit=False) as db:
        with db.begin():
            yield db


DB = Annotated[Session, Depends(transaction, scope="function")]


def current(req: Request, db: DB):
    return identify(req, db)


Owner = Annotated[Identity, Depends(current, scope="function")]


def snapshot(db: Session, auth: Identity):
    key = auth.user.id
    profile = db.get(Profile, key)
    return dict(username=auth.user.username, nickname=profile.nickname, version=profile.version,
                visibility=db.get(Privacy, key).visibility, avatar=db.get(Avatar, key).template,
                room=db.get(Room, key).template, csrf=auth.csrf,
                expires_at=auth.session.expires_at)


def locked_user(db: Session, username: str):
    return db.scalar(select(User).where(User.username == username).with_for_update())


def revoke(db: Session, user: User):
    db.execute(delete(SessionRecord).where(SessionRecord.user_id == user.id))


@router.post("/auth/register", status_code=201, dependencies=[Depends(check_origin)])
def register(data: Register, req: Request, response: Response, db: DB):
    """同时创建账户和私人空间。恢复码仅在本次响应中返回。"""
    ip_limit(req, "register", 15)
    code = secrets.token_urlsafe(24)
    user = User(username=data.username, password_hash=hasher.hash(data.password.get_secret_value()),
                recovery_digest=digest(req, "recovery", code))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "该用户名不可用") from None
    db.add_all(cls(user_id=user.id) for cls in [Profile, Privacy, Avatar, Room, Preferences])
    audit(db, user, "register")
    auth = issue(db, req, response, user, data.remember)
    return {**snapshot(db, auth), "recovery_code": code}


@router.post("/auth/login", dependencies=[Depends(check_origin)])
def login(data: SignIn, req: Request, response: Response, db: DB):
    ip_limit(req, "login", 60)
    name=data.username.lower().strip()
    limit(req, "login", name, 12)
    if "@" in name:
        from .providers import linked
        link=linked(db,req,"email",name)
        user=db.get(User,link.user_id,with_for_update=True) if link else None
    else:
        user=locked_user(db,name)
    password = data.password.get_secret_value()
    valid = verify(user.password_hash if user else dummy, password)
    if not valid or not user:
        raise HTTPException(401, "用户名或密码不正确")
    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hasher.hash(password)
    audit(db, user, "login")
    return snapshot(db, issue(db, req, response, user, data.remember))


@router.get("/me")
def me(db: DB, auth: Owner):
    """始终由当前会话确定归属，不接受前端指定的所有者。"""
    return snapshot(db, auth)


@router.get("/me/local-album")
def local_album(req: Request, auth: Owner):
    """Scope encrypted, device-local media to an immutable account ID."""
    owner = str(auth.user.id)
    return {"bucket": digest(req, "noel-storage-v1", owner),
            "key": digest(req, "noel-encryption-v1", owner)}


@router.patch("/me")
def rename(data: Edit, db: DB, auth: Owner):
    result = db.execute(update(Profile).where(Profile.user_id == auth.user.id,
                        Profile.version == data.version).values(
                            nickname=data.nickname, version=Profile.version + 1))
    if result.rowcount != 1:
        raise HTTPException(409, "其他设备已修改资料，请刷新后再编辑")
    return snapshot(db, auth)


@router.post("/auth/logout", status_code=204)
def logout(req: Request, response: Response, db: DB, auth: Owner):
    db.delete(auth.session)
    audit(db, auth.user, "logout")
    forget(req, response)


@router.get("/me/sessions")
def sessions(db: DB, auth: Owner):
    rows = db.scalars(select(SessionRecord).where(SessionRecord.user_id == auth.user.id,
                      SessionRecord.expires_at > now()).order_by(SessionRecord.created_at.desc()))
    return [dict(id=s.id, device=s.device, current=s.id == auth.session.id,
                 created_at=s.created_at, expires_at=s.expires_at) for s in rows]


@router.delete("/me/sessions/{session_id}", status_code=204)
def end_session(session_id: str, db: DB, auth: Owner):
    q = delete(SessionRecord).where(SessionRecord.user_id == auth.user.id,
                                   SessionRecord.id != auth.session.id)
    if session_id != "others":
        q = q.where(SessionRecord.id == session_id)
    if not db.execute(q).rowcount and session_id != "others":
        raise HTTPException(404, "会话不存在")
    audit(db, auth.user, "revoke")


def confirm(req: Request, data: Confirm, user: User):
    limit(req, "confirm", user.id, 8)
    if not verify(user.password_hash, data.password.get_secret_value()):
        raise HTTPException(403, "当前密码不正确")


def rotate(req: Request, db: Session, user: User, password: SecretStr):
    code = secrets.token_urlsafe(24)
    user.password_hash = hasher.hash(password.get_secret_value())
    user.recovery_digest = digest(req, "recovery", code)
    revoke(db, user)
    return code


@router.post("/me/password")
def change(data: Change, req: Request, response: Response, db: DB, auth: Owner):
    confirm(req, data, auth.user)
    if data.password.get_secret_value() == data.new_password.get_secret_value():
        raise HTTPException(422, "新密码须与原密码不同")
    code = rotate(req, db, auth.user, data.new_password)
    audit(db, auth.user, "password_change")
    return {**snapshot(db, issue(db, req, response, auth.user, False)), "recovery_code": code}


@router.post("/auth/reset", dependencies=[Depends(check_origin)])
def reset(data: Reset, req: Request, db: DB):
    """用一次性恢复码找回账户，重置后必须重新登录。"""
    ip_limit(req, "reset", 25)
    limit(req, "reset", data.username, 6)
    user = locked_user(db, data.username)
    actual = digest(req, "recovery", data.recovery_code.get_secret_value())
    if not secrets.compare_digest(actual, user.recovery_digest if user else "0"*64) or not user:
        raise HTTPException(400, "用户名或恢复码无效")
    code = rotate(req, db, user, data.new_password)
    audit(db, user, "password_reset")
    return {"recovery_code": code}


@router.delete("/me", status_code=204)
def close(data: Confirm, req: Request, response: Response, db: DB, auth: Owner):
    confirm(req, data, auth.user)
    db.delete(auth.user)
    forget(req, response)
