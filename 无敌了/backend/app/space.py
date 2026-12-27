"""发布时生成白名单快照。访问者永远不读取草稿，权限按每次请求重新判断。"""
import io
import secrets
from typing import Literal
import av
from fastapi import APIRouter, HTTPException, Request, Response, Body
from pydantic import Field
from sqlalchemy import select, delete, func, update
from . import models as m, resume, room
from .api import DB, Owner, Payload, confirm, Confirm, revoke
from .security import audit, digest, identify, limit

router = APIRouter(prefix="/api/v1")
quota = 64 * 1024 ** 2


def admin(req, auth):
    return auth.user.id in req.app.state.settings.admin_ids.split(",")


def videos(data):
    return {p["videoId"] for p in (data or {}).get("projects", []) if p.get("videoId")}


def used(db, key):
    return db.scalar(select(func.sum(m.Asset.size)).where(m.Asset.user_id == key)) or 0


@router.post("/me/assets")
def upload(req: Request, db: DB, auth: Owner, raw: bytes = Body(media_type="video/mp4")):
    key = auth.user.id
    limit(req,"upload",key,16)
    mime = req.headers.get("content-type")
    if mime not in ("video/mp4","video/webm") or not 32 <= len(raw) <= 16*1024**2:
        raise HTTPException(415,"仅接受 16 MB 以内的 MP4 或 WebM")
    if used(db,key)+len(raw)>quota or db.scalar(select(func.count()).select_from(m.Asset).where(m.Asset.user_id==key))>=40:
        raise HTTPException(413,"请先清理未使用的视频")
    try:
        mp4 = mime=="video/mp4"
        if (mp4 and raw[4:8]!=b"ftyp") or (not mp4 and not raw.startswith(bytes.fromhex("1a45dfa3"))):
            raise ValueError()
        with av.open(io.BytesIO(raw), format="mov" if mp4 else "matroska", options={"protocol_whitelist":"pipe"}) as movie:
            stream, = movie.streams.video
            if (not 0 < (movie.duration or 0) <= 120*av.time_base or
                max(stream.codec_context.width,stream.codec_context.height)>2048 or stream.codec_context.name not in ("h264","vp8","vp9","av1") or
                any(s.type not in ("audio","video") for s in movie.streams)):
                raise ValueError()
            next(movie.decode(video=0))
    except Exception:
        raise HTTPException(422,"视频无法解码，请使用两分钟以内、长边不超过 2048 的短片") from None
    asset=m.Asset(user_id=key,mime=mime,size=len(raw),data=raw)
    db.add(asset)
    db.flush()
    return {"id":asset.id}


def stream(db,key,asset_id):
    asset=db.scalar(select(m.Asset).where(m.Asset.id==asset_id,m.Asset.user_id==key))
    if not asset:
        raise HTTPException(404,"文件不可用")
    return Response(asset.data,media_type=asset.mime,headers={"Content-Security-Policy":"default-src 'none'; sandbox"})


@router.get("/me/assets/{asset_id}")
def private_asset(asset_id:str,req:Request,db:DB,auth:Owner):
    return stream(db,room.read_key(auth,req),asset_id)


class Options(Payload):
    visibility: Literal["private","public","link","allowlist"]="private"
    viewers: list[str]=Field(default_factory=list,max_length=50)
    profile: bool=False
    name: bool=False
    education: bool=False
    birth: bool=False
    quotes: bool=False
    experiences: bool=False
    projects: bool=False
    contacts: bool=False
    room: bool=False
    download: bool=False
    stats: bool=False
    hours: int=Field(default=24,ge=1,le=720)
    revision: int=Field(ge=0)
    roomVersion: int=Field(ge=1)


def project(options,req,db,auth):
    draft=resume.read_resume(req,db,auth)
    if options.revision!=draft["revision"]:
        raise HTTPException(409,"草稿已变化，请重新预览")
    data=draft["content"] or {}
    out={k:data[k] for k in ("theme","background","font","texture","nav") if k in data}
    for flag,keys in [("profile","photo intro bio role field interests plan title closing"),("name","name english"),
                      ("birth","birth"),("education","school college major grade"),("quotes","quotes")]:
        if getattr(options,flag):
            out.update({k:data[k] for k in keys.split() if k in data})
    for k in ("experiences","projects","contacts"):
        if getattr(options,k):
            out[k]=[row for row in data.get(k,[]) if row.get("public") and row["visible"]]
    if data.get("hideIntro"):
        out.pop("intro",None)
    if data.get("hideNotes"):
        out.pop("quotes",None)
    if options.experiences:
        out["skills"]=data.get("skills",[])
    if options.room:
        home=room.current(req,db,auth)
        if home["version"]!=options.roomVersion:
            raise HTTPException(409,"小屋已变化，请刷新")
        snap=home["snapshot"]
        out["room"]={**snap["plan"],"furniture":snap["furniture"]} if snap else room.seed
    out["download"]=options.download
    return out


@router.post("/me/preview")
def preview(data:Options,req:Request,db:DB,auth:Owner):
    return project(data,req,db,auth)


def withdraw(db,key):
    for table in (m.Share,m.Grant,m.Publication):
        db.execute(delete(table).where(table.user_id==key))
    db.get(m.Privacy,key).visibility="private"
    db.get(m.Preferences,key).settings={}


@router.delete("/me/publication")
def unpublish(db:DB,auth:Owner):
    withdraw(db,auth.user.id)
    audit(db,auth.user,"withdraw")
    return {"ok":True}


@router.put("/me/publication")
def publish(data:Options,req:Request,db:DB,auth:Owner):
    key=auth.user.id
    state=db.get(m.Control,key)
    if state and state.blocked:
        raise HTTPException(403,"发布权限已暂停")
    document=project(data,req,db,auth)
    withdraw(db,key)
    db.flush()
    token=""
    if data.visibility!="private":
        db.add(m.Publication(user_id=key,revision=data.revision,document=document))
        db.get(m.Privacy,key).visibility=data.visibility
        db.get(m.Preferences,key).settings=data.model_dump(exclude={"viewers"})
        if data.visibility=="link":
            token=secrets.token_urlsafe(32)
            db.add(m.Share(user_id=key,token=digest(req,"share",token),expires=m.now()+data.hours*3600))
        if data.visibility=="allowlist":
            names=set(v.strip().lower() for v in data.viewers)
            ids=db.scalars(select(m.User.id).where(m.User.username.in_(names),m.User.id!=key)).all()
            if not names or len(ids)!=len(names):
                raise HTTPException(422,"请填写有效的其他账户用户名")
            db.add_all(m.Grant(user_id=key,viewer=v) for v in ids)
    audit(db,auth.user,"publish_"+data.visibility)
    return {"path":"/u/"+auth.user.username+("#"+token if token else "") if data.visibility!="private" else ""}


def access(username,req,db):
    user=db.scalar(select(m.User).where(m.User.username==username))
    no=HTTPException(404,"主页不可访问或分享已过期")
    if not user:
        raise no
    key=user.id
    state=db.get(m.Control,key)
    if state and (state.blocked or state.suspended):
        raise no
    mode=db.get(m.Privacy,key).visibility
    ok=mode=="public"
    if mode=="link":
        link=db.get(m.Share,key)
        ok=link and link.expires>m.now() and secrets.compare_digest(link.token,digest(req,"share",req.headers.get("x-share","")))
    if not ok and mode!="private":
        try:
            viewer=identify(req,db).user.id
        except HTTPException:
            raise no from None
        ok=viewer==key or (mode=="allowlist" and db.get(m.Grant,(key,viewer)))
    if not ok:
        raise no
    pub=db.get(m.Publication,key)
    if not pub:
        raise no
    return pub


@router.get("/pages/{username}")
def page(username:str,req:Request,db:DB):
    pub=access(username,req,db)
    if db.get(m.Preferences,pub.user_id).settings.get("stats"):
        db.execute(update(m.Publication).where(m.Publication.user_id==pub.user_id).values(views=m.Publication.views+1))
    return pub.document


@router.get("/pages/{username}/{asset_id}")
def public_asset(username:str,asset_id:str,req:Request,db:DB):
    pub=access(username,req,db)
    if asset_id not in videos(pub.document):
        raise HTTPException(404,"视频未发布")
    return stream(db,pub.user_id,asset_id)


def references(db,key,draft):
    pub=db.get(m.Publication,key)
    refs=videos(draft)|videos(pub.document if pub else None)
    for row in db.scalars(select(m.Backup.document).where(m.Backup.user_id==key)):
        refs.update(videos(row))
    return refs


@router.get("/me/center")
def center(req:Request,db:DB,auth:Owner):
    key=room.read_key(auth,req)
    draft=resume.read_resume(req,db,auth)
    refs=references(db,key,draft["content"])
    pub=db.get(m.Publication,key)
    share=db.get(m.Share,key)
    return dict(setup=bool(db.get(m.Challenge,digest(req,"setup",key))),admin=admin(req,auth),revision=draft["revision"],roomVersion=db.get(m.Room,key).version,
        options=db.get(m.Preferences,key).settings,views=pub.views if pub else 0,expires=share.expires if share else 0,
        viewers=db.scalars(select(m.User.username).join(m.Grant,m.Grant.viewer==m.User.id).where(m.Grant.user_id==key)).all(),
        backups=db.scalars(select(m.Backup.revision).where(m.Backup.user_id==key).order_by(m.Backup.revision.desc())).all(),
        identities={r.kind:r.masked for r in db.scalars(select(m.IdentityLink).where(m.IdentityLink.user_id==key))},
        used=used(db,key),quota=quota,assets=[dict(id=r.id,size=r.size,used=r.id in refs)
            for r in db.scalars(select(m.Asset).where(m.Asset.user_id==key))])


@router.delete("/me/assets")
def clean(req:Request,db:DB,auth:Owner):
    key=auth.user.id
    refs=references(db,key,resume.read_resume(req,db,auth)["content"])
    return {"removed":db.execute(delete(m.Asset).where(m.Asset.user_id==key,m.Asset.id.not_in(refs))).rowcount}


@router.post("/me/backups")
def backup(req:Request,db:DB,auth:Owner):
    draft=resume.read_resume(req,db,auth)
    key=auth.user.id
    if not draft["content"]:
        raise HTTPException(422,"请先保存一次履历")
    db.merge(m.Backup(user_id=key,revision=draft["revision"],document=draft["content"]))
    db.flush()
    old=db.scalars(select(m.Backup.revision).where(m.Backup.user_id==key).order_by(m.Backup.revision.desc()).offset(5)).all()
    db.execute(delete(m.Backup).where(m.Backup.user_id==key,m.Backup.revision.in_(old)))
    return {"ok":True}


class Restore(Payload):
    revision:int


@router.get("/me/backups/{version}")
def preview_backup(version:int,req:Request,db:DB,auth:Owner):
    item=db.get(m.Backup,(room.read_key(auth,req),version))
    if not item:
        raise HTTPException(404,"备份不存在")
    return {"content":item.document}


@router.post("/me/backups/{version}")
def restore(version:int,data:Restore,req:Request,db:DB,auth:Owner):
    item=db.get(m.Backup,(auth.user.id,version))
    if not item:
        raise HTTPException(404,"备份不存在")
    return resume.write_resume(resume.Save(revision=data.revision,content=item.document),req,db,auth)


@router.get("/me/export")
def export(req:Request,db:DB,auth:Owner):
    return dict(username=auth.user.username,nickname=db.get(m.Profile,auth.user.id).nickname,
        resume=resume.read_resume(req,db,auth),room=room.current(req,db,auth),center=center(req,db,auth))


class Defaults(Payload):
    announcement:str=Field(default="",max_length=80)
    brightness:float=Field(default=1,ge=.6,le=1.4)
    speed:float=Field(default=1,ge=.6,le=1.5)
    distance:float=Field(default=3,ge=2,le=4)
    sofa:str=Field(default="#906545",pattern="^#[a-fA-F0-9]{6}$")
    furniture:dict[str,str]=Field(default_factory=dict,max_length=180)


@router.get("/site")
def defaults(db:DB):
    site=db.get(m.Site,1)
    return site.config if site else {}


def guard(req,auth):
    room.read_key(auth,req)
    if not admin(req,auth):
        raise HTTPException(403,"需要管理员权限")


@router.get("/admin")
def dashboard(req:Request,db:DB,auth:Owner):
    guard(req,auth)
    def count(model,*where):
        return db.scalar(select(func.count()).select_from(model).where(*where))
    users=db.execute(select(m.User,m.Control,m.Privacy.visibility).outerjoin(m.Control,m.Control.user_id==m.User.id)
        .join(m.Privacy,m.Privacy.user_id==m.User.id).order_by(m.User.created_at.desc()).limit(200))
    return dict(status="在线",users=count(m.User),new=count(m.User,m.User.created_at>=m.now()-86400),
        active=count(m.User,m.User.last_login>=m.now()-604800),projects=count(m.Project),rooms=count(m.Room),
        bytes=db.scalar(select(func.sum(m.Asset.size))) or 0,
        accounts=[dict(username=u.username,suspended=bool(c and c.suspended),blocked=bool(c and c.blocked),visibility=v)
                  for u,c,v in users],events=[dict(event=a.event,time=a.created_at) for a in
                  db.scalars(select(m.Audit).order_by(m.Audit.created_at.desc()).limit(25))])


class Manage(Confirm):
    action:Literal["suspend","resume","block","unblock","configure"]
    username:str=Field(default="",max_length=32)
    config:Defaults|None=None


@router.post("/admin")
def manage(data:Manage,req:Request,db:DB,auth:Owner):
    guard(req,auth)
    confirm(req,data,auth.user)
    if data.action=="configure" and data.config:
        import re
        ids={f["id"] for f in room.seed["furniture"]}
        if any(k not in ids or not re.fullmatch("#[a-fA-F0-9]{6}",v) for k,v in data.config.furniture.items()):
            raise HTTPException(422,"仅支持调整已有家具配色")
        db.merge(m.Site(id=1,config=data.config.model_dump()))
    else:
        user=db.scalar(select(m.User).where(m.User.username==data.username).with_for_update())
        if not user or user.id in req.app.state.settings.admin_ids.split(",") or data.action=="configure":
            raise HTTPException(422,"目标不可用")
        state=db.get(m.Control,user.id) or m.Control(user_id=user.id)
        db.add(state)
        if data.action in ("block","unblock"):
            state.blocked=data.action=="block"
            if state.blocked:
                withdraw(db,user.id)
        else:
            state.suspended=data.action=="suspend"
            if state.suspended:
                revoke(db,user)
                withdraw(db,user.id)
        audit(db,user,"managed_"+data.action)
    audit(db,auth.user,"admin_"+data.action)
    return {"ok":True}
