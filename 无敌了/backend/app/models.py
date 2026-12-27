"""账户及私人空间的所有权边界。时间统一用 UTC Unix 秒。"""
from uuid import uuid4
import time
from sqlalchemy import BigInteger, String, ForeignKey, Index, JSON, CheckConstraint, ForeignKeyConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now():
    return int(time.time())


def uid():
    return uuid4().hex


class Base(DeclarativeBase):
    pass


def owner():
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    username: Mapped[str] = mapped_column(String(32), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    recovery_digest: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[int] = mapped_column(BigInteger, default=now)
    last_login: Mapped[int] = mapped_column(BigInteger, default=now)


class SessionRecord(Base):
    __tablename__ = "user_sessions"
    __table_args__ = (Index("ix_owner_expiry", "user_id", "expires_at"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    token_digest: Mapped[str] = mapped_column(String(64), unique=True)
    device: Mapped[str] = mapped_column(String(24))
    created_at: Mapped[int] = mapped_column(BigInteger, default=now)
    expires_at: Mapped[int] = mapped_column(BigInteger, index=True)


class Profile(Base):
    __tablename__ = "user_profiles"
    user_id: Mapped[str] = owner()
    nickname: Mapped[str] = mapped_column(String(48), default="")
    version: Mapped[int] = mapped_column(default=1)
    updated_at: Mapped[int] = mapped_column(BigInteger, default=now, onupdate=now)


class Privacy(Base):
    __tablename__ = "privacy_settings"
    user_id: Mapped[str] = owner()
    visibility: Mapped[str] = mapped_column(String(16), default="private")
    __table_args__ = (CheckConstraint("visibility IN ('private','public','link','allowlist')",
                                      name="ck_visibility"),)


class Preferences(Base):
    __tablename__ = "user_preferences"
    user_id: Mapped[str] = owner()
    settings: Mapped[dict] = mapped_column(JSON, default=dict)


class Avatar(Base):
    __tablename__ = "avatars"
    user_id: Mapped[str] = owner()
    template: Mapped[str] = mapped_column(String(48), default="f2516649")
    settings: Mapped[dict] = mapped_column(JSON, default=dict)


class Room(Base):
    __tablename__ = "rooms"
    user_id: Mapped[str] = owner()
    template: Mapped[str] = mapped_column(String(48), default="cozy-v1")
    changes: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(default=1)


class Throttle(Base):
    __tablename__ = "auth_limits"
    bucket: Mapped[str] = mapped_column(String(64), primary_key=True)
    hits: Mapped[int]
    expires_at: Mapped[int] = mapped_column(BigInteger, index=True)


class Audit(Base):
    __tablename__ = "audit_logs"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    event: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[int] = mapped_column(BigInteger, default=now, index=True)


class Resume(Base):
    __tablename__ = "resumes"
    user_id: Mapped[str] = owner()
    revision: Mapped[int] = mapped_column(default=1)
    fields: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[int] = mapped_column(BigInteger, default=now, onupdate=now)


class Ordered:
    user_id: Mapped[str] = owner()
    sort_order: Mapped[int] = mapped_column(primary_key=True)
    fields: Mapped[dict] = mapped_column(JSON)


class Quote(Ordered, Base):
    __tablename__ = "quotes"


class Experience(Ordered, Base):
    __tablename__ = "resume_experiences"


class Skill(Ordered, Base):
    __tablename__ = "skills"


class Contact(Ordered, Base):
    __tablename__ = "contact_methods"


class Category(Base):
    __tablename__ = "project_categories"
    user_id: Mapped[str] = owner()
    category: Mapped[str] = mapped_column(String(16), primary_key=True)


class Project(Ordered, Base):
    __tablename__ = "projects"
    category: Mapped[str] = mapped_column(String(16))
    __table_args__ = (ForeignKeyConstraint(["user_id", "category"],
                      ["project_categories.user_id", "project_categories.category"], ondelete="CASCADE"),)


class Media(Base):
    __tablename__ = "project_media"
    user_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    project_order: Mapped[int] = mapped_column(primary_key=True)
    sort_order: Mapped[int] = mapped_column(primary_key=True)
    image: Mapped[str] = mapped_column(JSON)
    __table_args__ = (ForeignKeyConstraint(["user_id", "project_order"],
                      ["projects.user_id", "projects.sort_order"], ondelete="CASCADE"),)


class RoomFurniture(Base):
    __tablename__ = "room_furniture"
    user_id: Mapped[str] = owner()
    furniture_id: Mapped[str] = mapped_column(String(80), primary_key=True)
    sort_order: Mapped[int]
    fields: Mapped[dict] = mapped_column(JSON)


class RoomVersion(Base):
    __tablename__ = "room_versions"
    user_id: Mapped[str] = owner()
    version: Mapped[int] = mapped_column(primary_key=True)
    label: Mapped[str] = mapped_column(String(36), default="")
    snapshot: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now)


class Publication(Base):
    __tablename__ = "page_publications"
    user_id: Mapped[str] = owner()
    revision: Mapped[int]
    document: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now)
    views: Mapped[int] = mapped_column(default=0)


class Grant(Base):
    __tablename__ = "page_grants"
    user_id: Mapped[str] = owner()
    viewer: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)


class Share(Base):
    __tablename__ = "share_links"
    user_id: Mapped[str] = owner()
    token: Mapped[str] = mapped_column(String(64))
    expires: Mapped[int] = mapped_column(BigInteger)


class Backup(Base):
    __tablename__ = "resume_backups"
    user_id: Mapped[str] = owner()
    revision: Mapped[int] = mapped_column(primary_key=True)
    document: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now)


from sqlalchemy import LargeBinary
from sqlalchemy.dialects.mysql import LONGBLOB


class Asset(Base):
    __tablename__ = "user_assets"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    size: Mapped[int]
    mime: Mapped[str] = mapped_column(String(32))
    data: Mapped[bytes] = mapped_column(LargeBinary().with_variant(LONGBLOB(), "mysql"), deferred=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now)


class IdentityLink(Base):
    __tablename__ = "user_identities"
    user_id: Mapped[str] = owner()
    kind: Mapped[str] = mapped_column(String(10), primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64), unique=True)
    masked: Mapped[str] = mapped_column(String(96))


class Challenge(Base):
    __tablename__ = "verification_codes"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(String(64))
    expires: Mapped[int] = mapped_column(BigInteger, index=True)
    attempts: Mapped[int] = mapped_column(default=0)


class Control(Base):
    __tablename__ = "account_controls"
    user_id: Mapped[str] = owner()
    suspended: Mapped[bool] = mapped_column(default=False)
    blocked: Mapped[bool] = mapped_column(default=False)


class Site(Base):
    __tablename__ = "site_settings"
    id: Mapped[int] = mapped_column(primary_key=True)
    config: Mapped[dict] = mapped_column(JSON)
