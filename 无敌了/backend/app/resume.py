"""整份履历一次提交，所有子表共用会话所有者和一个修订号。"""
import base64
import io
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from PIL import Image
from pydantic import AfterValidator, Field, HttpUrl, StringConstraints, model_validator
from sqlalchemy import delete, select

from . import models as m
from .api import DB, Owner, Payload
from .security import audit, limit

router = APIRouter(prefix="/api/v1/me")
Text = Annotated[str, StringConstraints(max_length=5000)]
Color = Annotated[str, StringConstraints(pattern=r"^#[a-fA-F0-9]{6}$")]
Key = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_-]{1,80}$")]


def url(value):
    if value:
        HttpUrl(value)
    return value


Link = Annotated[Text, AfterValidator(url)]
Photo = Annotated[str, StringConstraints(max_length=8000000, pattern=(
    r"^(\./portfolio/[a-zA-Z0-9_-]+\.webp|data:image/(webp|png|jpeg);base64,[a-zA-Z0-9+/=]+)?$"))]


class Item(Payload):
    id: Key


class Quote(Item):
    text: Text
    author: Text
    source: Text
    reference: Link


class Experience(Item):
    date: Text
    type: Text
    title: Text
    description: Text
    milestone: bool
    public: bool = False
    visible: bool


class Skill(Item):
    name: Text
    level: Text
    category: Text
    image: Photo


class Contact(Item):
    kind: Literal["phone", "email", "other"]
    label: Text
    value: Text
    link: Link
    icon: Text
    public: bool = False
    visible: bool


class Project(Item):
    name: Text
    subtitle: Text
    summary: Text
    detail: Text
    category: Literal["web", "ai", "course"]
    date: Text
    image: Photo
    shots: list[Photo] = Field(max_length=40)
    tech: list[Text] = Field(max_length=100)
    features: Text
    role: Text
    challenge: Text
    solution: Text
    result: Text
    url: Link
    github: Link
    public: bool = False
    visible: bool
    videoId: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")] | None = None
    featured: bool


tables = dict(quotes=m.Quote, experiences=m.Experience, skills=m.Skill,
              contacts=m.Contact, projects=m.Project)


class Content(Payload):
    categoryNames: list[Annotated[str, StringConstraints(max_length=12)]] = Field(default_factory=list,max_length=3)
    font: Literal["default","serif","mono"] = "default"
    texture: Literal["original","plain","paper"] = "original"
    nav: list[Annotated[str, StringConstraints(max_length=10)]] = Field(default_factory=list,max_length=5)
    hideNotes: bool = False
    hideIntro: bool = False
    version: Literal[1]
    name: Text
    english: Text
    photo: Photo
    birth: Text
    school: Text
    college: Text
    major: Text
    grade: Text
    role: Text
    field: Text
    intro: Text
    bio: Text
    interests: Text
    plan: Text
    title: Text
    closing: Text
    auto: bool
    interval: float = Field(ge=2, le=120)
    random: bool
    first: Text
    theme: Color
    background: Color
    ripple: float = Field(ge=0, le=1.5)
    sensitivity: float = Field(ge=0, le=1.5)
    speed: float = Field(ge=.5, le=2)
    effects: bool
    quotes: list[Quote] = Field(max_length=250)
    experiences: list[Experience] = Field(max_length=250)
    contacts: list[Contact] = Field(max_length=250)
    skills: list[Skill] = Field(max_length=250)
    projects: list[Project] = Field(max_length=250)

    @model_validator(mode="after")
    def unique(self):
        for key in tables:
            rows = getattr(self, key)
            if len({r.id for r in rows}) != len(rows):
                raise ValueError("编号重复")
        if self.first and not any(q.id == self.first for q in self.quotes):
            raise ValueError("默认名言不存在")
        return self


class Save(Payload):
    revision: int = Field(ge=0, lt=2147483647)
    content: Content


def images(data):
    yield data.photo
    for skill in data.skills:
        yield skill.image
    for project in data.projects:
        yield project.image
        yield from project.shots


def validate_images(data):
    pixels = 0
    for image in images(data):
        if not image.startswith("data:"):
            continue
        header, encoded = image.split(",", 1)
        try:
            with Image.open(io.BytesIO(base64.b64decode(encoded, validate=True)),
                            formats=["JPEG", "PNG", "WEBP"]) as im:
                pixels += im.width * im.height
                if (header != f"data:image/{im.format.lower()};base64" or im.is_animated
                        or max(im.size) > 4096 or pixels > 48000000):
                    raise ValueError()
                im.load()
        except Exception as error:
            raise HTTPException(422, "图片无效或尺寸超限，请使用静态 JPG、PNG、WebP") from error


@router.get("/resume")
def read_resume(req: Request, db: DB, auth: Owner):
    # 旧标签页持有的令牌不能读取刚切换的另一个账户。
    if not secrets.compare_digest(req.headers.get("x-csrf-token", "").encode(), auth.csrf.encode()):
        raise HTTPException(403, "会话已变化，请刷新")
    key = auth.user.id
    record = db.get(m.Resume, key, with_for_update={"read": True})
    if not record:
        return dict(revision=0, content=None)
    result = dict(record.fields)
    for name, table in tables.items():
        rows = db.scalars(select(table).where(table.user_id == key).order_by(table.sort_order))
        result[name] = [dict(row.fields) for row in rows]
    for row in db.scalars(select(m.Media).where(m.Media.user_id == key).order_by(m.Media.sort_order)):
        project = result["projects"][row.project_order]
        if row.sort_order == 0:
            project["image"] = row.image
        else:
            project["shots"].append(row.image)
    return dict(revision=record.revision, content=result)


@router.put("/resume")
def write_resume(data: Save, req: Request, db: DB, auth: Owner):
    key = auth.user.id
    limit(req, "resume", key, 60)
    record = db.get(m.Resume, key, with_for_update=True)
    if data.revision != (record.revision if record else 0):
        raise HTTPException(409, "其他页面已保存新版本。请先导出草稿，再刷新查看最新内容。")
    validate_images(data.content)
    fields = data.content.model_dump(exclude_unset=True, exclude_none=True)
    ids = {p.videoId for p in data.content.projects if p.videoId}
    if ids and set(db.scalars(select(m.Asset.id).where(m.Asset.user_id == key, m.Asset.id.in_(ids)))) != ids:
        raise HTTPException(422, "视频不存在或不属于本账户，请重新上传")
    rows = {name: fields.pop(name) for name in tables}
    if record:
        record.revision += 1
        record.fields = fields
        for table in tables.values():
            db.execute(delete(table).where(table.user_id == key))
    else:
        db.add(m.Resume(user_id=key, revision=1, fields=fields))
        db.add_all(m.Category(user_id=key, category=c) for c in ("web", "ai", "course"))
        db.flush()
    media = []
    for name, table in tables.items():
        for i, row in enumerate(rows[name]):
            args = {}
            if name == "projects":
                args["category"] = row["category"]
                for j, image in enumerate([row["image"], *row["shots"]]):
                    media.append(m.Media(user_id=key, project_order=i, sort_order=j, image=image))
                row.update(image="", shots=[])
            db.add(table(user_id=key, sort_order=i, fields=row, **args))
    db.flush()
    db.add_all(media)
    audit(db, auth.user, "resume_save")
    return dict(revision=data.revision + 1)
