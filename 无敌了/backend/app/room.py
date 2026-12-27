"""小屋仅保存可编辑参数，模型和纹理使用项目内置资源。"""
import json
import re
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field, StringConstraints, model_validator
from sqlalchemy import delete, select

from .api import DB, Owner, Payload
from .config import BASE
from .models import Room, Avatar, RoomFurniture, RoomVersion, now
from .security import audit, limit

router = APIRouter(prefix="/api/v1/me/room")
seed = json.loads((BASE.parent / "src/room/data/room.json").read_text(encoding="utf8"))
kinds = {f["type"] for f in seed["furniture"]}
rooms = {r["id"] for r in seed["rooms"]}
walls = {w["id"] for w in seed["walls"]}
Key = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,80}$")]
Size = Annotated[float, Field(gt=0, le=15000)]
Coord = Annotated[float, Field(ge=-100000, le=100000)]


class Dimensions(Payload):
    w: Size
    d: Size
    h: Size


class Mount(Payload):
    wallId: Key
    side: Literal["left", "right"]


class Furniture(Payload):
    id: Key
    type: Key
    roomId: Key
    position: list[Coord] = Field(min_length=2, max_length=2)
    rotation: float = Field(ge=-360, le=360)
    elevation: float = Field(ge=0, le=5000)
    size: Dimensions
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    wallMount: Mount | None = None


class View(Payload):
    x: Coord
    z: Coord
    yaw: float = Field(ge=-100000, le=100000)
    pitch: float = Field(ge=-1.35, le=1.35)
    mode: Literal["first", "follow"]


class Settings(Payload):
    avatar: Literal["f2516649"]
    speed: float = Field(ge=.6, le=1.5)
    brightness: float = Field(ge=.6, le=1.4)
    distance: float = Field(ge=2, le=4)


def validate_plan(plan):
    # 只允许原户型和内置材质，不能用导入文件覆盖模型路径或注入外部资源。
    if set(plan) != set(seed) - {"furniture"}:
        raise ValueError()
    for key in ("schemaVersion", "units", "coordinateSystem", "doors", "windows", "avatar", "defaults"):
        if plan[key] != seed[key]:
            raise ValueError()
    materials = plan["materials"]
    if not isinstance(materials, dict) or materials.keys() != seed["materials"].keys():
        raise ValueError()
    for name, mat in materials.items():
        if not isinstance(mat, dict) or not isinstance(mat.get("color"), str) or not re.fullmatch(
                "#[0-9a-fA-F]{6}", mat["color"]) or mat != dict(seed["materials"][name], color=mat["color"]):
            raise ValueError()
    for key, field, surface in (("rooms", "floorMaterial", "floor"), ("walls", "material", "wall")):
        if not isinstance(plan[key], list):
            raise ValueError()
        for row, base in zip(plan[key], seed[key], strict=True):
            if not isinstance(row, dict) or not isinstance(row.get(field), str):
                raise ValueError()
            if materials.get(row[field], {}).get("surface") != surface:
                raise ValueError()
            if {k: v for k, v in row.items() if k not in (field, "tileSize", "textureRotation")} != {
                    k: v for k, v in base.items() if k != field}:
                raise ValueError()
            tile, angle = row.get("tileSize", [100, 100]), row.get("textureRotation", 0)
            if not isinstance(tile, list) or len(tile) != 2 or not all(
                    type(n) in (float, int) and 20 <= n <= 10000 for n in tile):
                raise ValueError()
            if type(angle) not in (float, int) or not 0 <= angle <= 360:
                raise ValueError()


class Snapshot(Payload):
    plan: dict
    furniture: list[Furniture] = Field(max_length=180)
    view: View
    settings: Settings

    @model_validator(mode="after")
    def valid(self):
        validate_plan(self.plan)
        if len({f.id.lower() for f in self.furniture}) != len(self.furniture):
            raise ValueError()
        for f in self.furniture:
            if f.roomId not in rooms or f.type not in kinds or (f.wallMount and f.wallMount.wallId not in walls):
                raise ValueError()
        return self


class Save(Payload):
    version: int = Field(ge=1, lt=2147483647)
    snapshot: Snapshot
    label: str = Field(default="", max_length=36)


def read_key(auth, req):
    if not secrets.compare_digest(req.headers.get("x-csrf-token", "").encode(), auth.csrf.encode()):
        raise HTTPException(403, "请刷新后再读取小屋")
    return auth.user.id


@router.get("")
def current(req: Request, db: DB, auth: Owner):
    key = read_key(auth, req)
    room = db.get(Room, key, with_for_update={"read": True})
    snapshot = None
    if room.changes:
        furniture = db.scalars(select(RoomFurniture.fields).where(
            RoomFurniture.user_id == key).order_by(RoomFurniture.sort_order)).all()
        snapshot = dict(plan=room.changes["plan"], view=room.changes["view"], furniture=furniture, settings=db.get(Avatar, key).settings)
    return dict(version=room.version, snapshot=snapshot, updated=room.changes.get("updated", 0))


@router.get("/versions")
def history(req: Request, db: DB, auth: Owner):
    key = read_key(auth, req)
    v = RoomVersion
    rows = db.execute(select(v.version, v.label, v.created_at).where(v.user_id == key).order_by(v.version.desc()))
    return [dict(r._mapping) for r in rows]


@router.get("/versions/{version}")
def previous(version: int, req: Request, db: DB, auth: Owner):
    row = db.get(RoomVersion, (read_key(auth, req), version))
    if not row:
        raise HTTPException(404, "未找到此存档")
    return row.snapshot


@router.post("/validate")
def validate(data: Snapshot, auth: Owner):
    return data.model_dump(exclude_none=True)


@router.put("")
def write(data: Save, req: Request, db: DB, auth: Owner):
    key = auth.user.id
    limit(req, "room", key, 360)
    room = db.get(Room, key, with_for_update=True)
    if room.version != data.version:
        raise HTTPException(409, "其他窗口已更新小屋")
    snapshot = data.snapshot.model_dump(exclude_none=True)
    label = data.label.strip()
    v = RoomVersion
    versions = db.execute(select(v.version, v.label).where(v.user_id == key).order_by(v.version.desc())).all()
    if label and sum(bool(r.label) for r in versions) >= 10:
        raise HTTPException(422, "最多保留 10 份副本，请先移除旧副本")
    # 仅淘汰普通存档，具名副本单独保留。
    expired = [r.version for r in versions if not r.label][20 if label else 19:]
    if expired:
        db.execute(delete(v).where(v.user_id == key, v.version.in_(expired)))
    room.version += 1
    stamp = now()
    room.changes = dict(plan=snapshot["plan"], view=snapshot["view"], updated=stamp)
    db.get(Avatar, key).settings = snapshot["settings"]
    db.execute(delete(RoomFurniture).where(RoomFurniture.user_id == key))
    db.add_all(RoomFurniture(user_id=key, furniture_id=f["id"], sort_order=i, fields=f)
               for i, f in enumerate(snapshot["furniture"]))
    db.add(v(user_id=key, version=room.version, label=label, created_at=stamp, snapshot=snapshot))
    audit(db, auth.user, "room_copy" if label else "room_save")
    return dict(version=room.version, updated=stamp)


@router.delete("/versions/{version}", status_code=204)
def remove_copy(version: int, db: DB, auth: Owner):
    row = db.get(RoomVersion, (auth.user.id, version))
    if not row or not row.label:
        raise HTTPException(404, "未找到此副本")
    db.delete(row)
