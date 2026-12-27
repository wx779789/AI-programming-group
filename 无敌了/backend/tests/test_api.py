import secrets

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import BASE, Settings, connect
from app.main import create_app
from app.models import (Audit, Avatar, Preferences, Privacy, Profile, Room, SessionRecord,
                        User, now)
from app.security import cleanup

ORIGIN = "http://127.0.0.1:8000"
API = ORIGIN + "/api/v1"
HEADERS = {"Origin": ORIGIN, "X-World-Request": "1"}


@pytest.fixture
def lab(tmp_path):
    # 临时库只在 pytest 自己的目录中创建，使用与 MySQL 相同的迁移。
    engine = connect(f"sqlite:///{tmp_path}/test.db")
    config = Config(str(BASE / "alembic.ini"))
    with engine.begin() as conn:
        config.attributes["connection"] = conn
        command.upgrade(config, "head")
    settings = Settings(_env_file=None, mysql_password=secrets.token_hex(32),
                        session_secret=secrets.token_hex(32), secure_cookie=False,
                        allowed_origins=ORIGIN)
    app = create_app(settings, engine)
    clients = []

    def new():
        c = TestClient(app, base_url=API, headers=HEADERS)
        clients.append(c)
        return c

    yield new, engine
    for c in clients:
        c.close()
    engine.dispose()


def credentials(name):
    return {"username": name, "password": secrets.token_urlsafe(22)}


def auth(c, data, action="register"):
    response = c.post(API + "/auth/" + action, json=data)
    assert response.status_code in (200, 201), response.text
    c.headers["x-csrf-token"] = response.json()["csrf"]
    return response


def test_three_owners(lab):
    new, engine = lab
    a, b, c = new(), new(), new()
    for client, name in zip([a, b, c], ["demo_a", "demo_b", "demo_c"]):
        result = auth(client, credentials(name)).json()
        assert result["nickname"] == "" and result["visibility"] == "private"
    with Session(engine) as db:
        for table in (User, Profile, Privacy, Preferences, Room, Avatar, SessionRecord):
            assert db.scalar(select(func.count()).select_from(table)) == 3
        aid = db.scalar(select(User.id).where(User.username == "demo_a"))
    edit = {"nickname": "虚拟用户甲", "version": 1}
    assert a.patch(API+"/me", json=edit).status_code == 200
    assert a.patch(API+"/me", json=edit).status_code == 409
    sid = a.get(API+"/me/sessions").json()[0]["id"]
    for other in [b, c]:
        assert other.get(API+"/me?user_id="+aid).json()["nickname"] == ""
        assert other.patch(API+"/me", json={**edit, "user_id": aid}).status_code == 422
        assert other.delete(API+"/me/sessions/"+sid).status_code == 404
    assert a.get(API+"/me").json()["nickname"] == "虚拟用户甲"


def test_login_and_clear(lab):
    new, engine = lab
    c = new()
    data = credentials("Demo_One")
    assert c.get(API+"/me").status_code == 401
    r = auth(c, data)
    assert "httponly" in r.headers["set-cookie"].lower()
    assert "max-age" not in r.headers["set-cookie"].lower()
    assert r.headers["cache-control"] == "no-store"
    assert r.json()["username"] == "demo_one"
    token = c.cookies["world_local"]
    with Session(engine) as db:
        user = db.scalar(select(User))
        assert user.password_hash.startswith("$argon2id$")
        assert user.recovery_digest != r.json()["recovery_code"]
        assert db.scalar(select(SessionRecord.token_digest)) != token
    assert c.post(API+"/auth/register", json=credentials("demo_one")).status_code == 409
    assert c.post(API+"/auth/logout").status_code == 204
    assert c.get(API+"/me").status_code == 401
    old = new()
    old.cookies.set("world_local", token)
    assert old.get(API+"/me").status_code == 401
    assert c.post(API+"/auth/login", json=credentials("demo_one")).status_code == 401
    r = auth(c, {**data, "remember": True}, "login")
    assert "Max-Age=2592000" in r.headers["set-cookie"]


def test_sessions_password_recovery_and_close(lab):
    new, engine = lab
    a, b = new(), new()
    data = credentials("demo_a")
    first = auth(a, data).json()
    auth(b, data, "login")
    assert len(a.get(API+"/me/sessions").json()) == 2
    assert a.delete(API+"/me/sessions/others").status_code == 204
    assert b.get(API+"/me").status_code == 401
    auth(b, data, "login")
    pwd = secrets.token_urlsafe(20)
    change = a.post(API+"/me/password", json=dict(password=data["password"], new_password=pwd))
    assert change.status_code == 200
    assert b.get(API+"/me").status_code == 401
    assert b.post(API+"/auth/login", json=data).status_code == 401
    reset = dict(username=data["username"], recovery_code=first["recovery_code"],
                 new_password=secrets.token_urlsafe(20))
    assert b.post(API+"/auth/reset", json=reset).status_code == 400
    reset["recovery_code"] = change.json()["recovery_code"]
    assert b.post(API+"/auth/reset", json=reset).status_code == 200
    assert b.post(API+"/auth/reset", json=reset).status_code == 400
    assert a.get(API+"/me").status_code == 401
    auth(b, dict(username="demo_a", password=reset["new_password"]), "login")
    assert b.request("DELETE", API+"/me", json=dict(password=pwd)).status_code == 403
    assert b.request("DELETE", API+"/me", json=dict(password=reset["new_password"])).status_code == 204
    with Session(engine) as db:
        for table in (User, Profile, Privacy, Preferences, Room, Avatar, SessionRecord, Audit):
            assert db.scalar(select(func.count()).select_from(table)) == 0


def test_origin_expiry_and_no_secret_in_error(lab):
    new, engine = lab
    c = new()
    data = credentials("demo_x")
    url = API+"/auth/register"
    assert c.post(url, json=data, headers={"origin": "https://example.org"}).status_code == 403
    bad = c.post(url, json={**data, "username": "x"})
    assert bad.status_code == 422 and data["password"] not in bad.text
    assert c.post(url, json={**data, "unused": "x"*8200}).status_code == 413
    auth(c, data)
    assert c.post(API+"/auth/logout", headers={"x-csrf-token": "x"}).status_code == 403
    with Session(engine) as db, db.begin():
        db.scalar(select(SessionRecord)).expires_at = now()-1
    assert c.get(API+"/me").status_code == 401
    with Session(engine) as db, db.begin():
        cleanup(db)
        assert db.scalar(select(SessionRecord)) is None


def test_throttle(lab):
    new, engine = lab
    c = new()
    for i in range(13):
        response = c.post(API+"/auth/login", json=credentials("demo_throttle"))
        assert response.status_code == (401 if i < 12 else 429)
    assert int(response.headers["retry-after"]) > 0


def test_private_resume(lab):
    from app.models import Resume, Contact
    new, engine = lab
    a, b = new(), new()
    path = API + "/me/resume"
    assert a.get(path).status_code == 401
    creds = credentials("writer")
    auth(a, creds)
    auth(b, credentials("reader"))
    fields = dict.fromkeys("name english photo birth school college major grade role field intro bio interests plan title closing first".split(), "")
    data = dict(fields, version=1, auto=True, interval=8, random=False, theme="#fff123",
                background="#123456", ripple=1, sensitivity=1, speed=1, effects=True,
                quotes=[], skills=[], projects=[], experiences=[], contacts=[
                    dict(id="c", kind="email", value="private@example.org", label="邮箱",
                         icon="", link="", visible=False)])
    doc = dict(revision=0, content=data)
    assert a.put(path, json=doc).status_code == 200
    assert b.get(path+"?username=writer").json()["content"] is None
    assert b.get(path, headers={"x-csrf-token": a.headers["x-csrf-token"]}).status_code == 403
    assert b.put(path, json=dict(doc, user_id="writer")).status_code == 422
    assert a.put(path, json=doc).status_code == 409
    doc["revision"] = 1
    for bad in [dict(photo="data:image/png;base64,YWJj"), dict(contacts=data["contacts"]*2),
                dict(first="missing"), dict(contacts=[dict(data["contacts"][0], link="file:///abc")])]:
        assert a.put(path, json=dict(doc, content=dict(data, **bad))).status_code == 422
    assert a.get(path).json() == doc
    assert a.request("DELETE", API+"/me", json={"password": creds["password"]}).status_code == 204
    with Session(engine) as db:
        for table in (Resume, Contact):
            assert not db.scalar(select(func.count()).select_from(table))


def test_room_private_history(lab):
    from copy import deepcopy
    from app.room import seed
    from app.models import RoomFurniture, RoomVersion
    new, engine = lab
    a, b, guest = new(), new(), new()
    path = API + "/me/room"
    creds = credentials("roomowner")
    auth(a, creds)
    auth(b, credentials("neighbor"))
    plan = deepcopy(seed)
    scene = dict(plan=plan, furniture=plan.pop("furniture")[:2],
                 view=dict(x=4200, z=11000, yaw=.1, pitch=0, mode="follow"),
                 settings=dict(avatar="f2516649", speed=1, brightness=1, distance=3))
    save = dict(version=1, snapshot=scene, label="样板")
    assert guest.get(path).status_code == 401
    assert a.put(path, json=save, headers={"x-csrf-token": ""}).status_code == 403
    assert a.put(path, json=save).status_code == 200
    assert a.get(path).json()["snapshot"] == scene
    assert b.get(path+"?username=roomowner").json()["snapshot"] is None
    assert b.get(path, headers={"x-csrf-token": a.headers["x-csrf-token"]}).status_code == 403
    assert b.get(path+"/versions").json() == []
    assert b.get(path+"/versions/2").status_code == 404
    assert b.delete(path+"/versions/2").status_code == 404
    assert b.put(path, json=dict(save, user_id="roomowner")).status_code == 422
    assert a.put(path, json=save).status_code == 409
    bad = deepcopy(scene)
    bad["plan"]["avatar"]["modelUrl"] = "https://example.org/avatar.glb"
    assert a.post(path+"/validate", json=bad).status_code == 422
    bad = deepcopy(scene)
    bad["furniture"][0]["type"] = "not_in_catalog"
    assert a.put(path, json=dict(snapshot=bad, version=2)).status_code == 422
    assert a.get(path).json()["version"] == 2
    scene["settings"]["speed"] = 1.25
    scene["furniture"].pop()
    for version in range(2, 24):
        assert a.put(path, json=dict(version=version, snapshot=scene)).status_code == 200
    assert a.get(path).json()["snapshot"] == scene
    assert len(a.get(path+"/versions").json()) == 21
    assert a.get(path+"/versions/2").json()["settings"]["speed"] == 1
    assert a.get(path+"/versions/3").status_code == 404
    assert a.delete(path+"/versions/2").status_code == 204
    assert a.request("DELETE", API+"/me", json={"password": creds["password"]}).status_code == 204
    with Session(engine) as db:
        for table in (RoomVersion, RoomFurniture):
            assert not db.scalar(select(func.count()).select_from(table))


def test_publish_privacy(lab):
    new, engine = lab
    a,b,c = new(),new(),new()
    auth(a,credentials("publisher"))
    auth(b,credentials("allowed"))
    auth(c,credentials("visitor"))
    me=API+"/me/"
    page=API+"/pages/publisher"
    data=dict.fromkeys("name english photo birth school college major grade role field intro bio interests plan title closing first".split(),"")
    data.update(version=1,auto=True,interval=8,random=False,theme="#fff123",background="#123456",
        ripple=1,sensitivity=1,speed=1,effects=True,quotes=[],skills=[],projects=[],experiences=[],
        name="private-name",intro="draft-one",birth="private-birth",contacts=[
          dict(id="x",kind="other",label="test",value="private-contact",icon="",link="",visible=True),
          dict(id="y",kind="other",label="test",value="shared-contact",icon="",link="",visible=True,public=True)])
    assert a.put(me+"resume",json=dict(content=data,revision=0)).is_success
    assert a.post(me+"backups").is_success
    assert b.post(me+"backups/1",json={"revision":0}).status_code==404
    opts=dict(visibility="allowlist",viewers=["allowed"],profile=True,contacts=True,revision=1,roomVersion=1)
    assert a.put(me+"publication",json=opts).is_success
    assert c.get(page).status_code==404
    response=b.get(page)
    assert response.is_success and "private-" not in response.text and "shared-contact" in response.text
    assert a.put(me+"publication",json=dict(opts,visibility="public")).is_success
    assert a.put(me+"resume",json=dict(content=dict(data,intro="updated"),revision=1)).is_success
    assert new().get(page).json()["intro"]=="draft-one"
    assert a.post(me+"backups/1",json={"revision":2}).is_success
    assert a.get(me+"resume").json()["content"]["intro"]=="draft-one"
    opts.update(visibility="link",revision=3)
    token=a.put(me+"publication",json=opts).json()["path"].split("#")[1]
    assert b.get(page).status_code==404
    assert c.get(page,headers={"x-share":token}).is_success
    assert a.delete(me+"publication").is_success
    assert c.get(page,headers={"x-share":token}).status_code==404
    assert c.get(API+"/admin").status_code==403
    assert c.post(me+"assets",content=b"bad"*90,headers={"content-type":"video/mp4"}).status_code==422


def test_otp_bind_replay_and_role(lab,monkeypatch):
    new,engine=lab
    a,b=new(),new()
    creds=credentials("manager")
    auth(a,creds)
    auth(b,credentials("normaluser"))
    assert a.post(API+"/auth/wechat",json={}).status_code==503
    target=dict(address="example@example.org",purpose="bind")
    assert a.post(API+"/auth/code",json=target).status_code==503
    cfg=a.app.state.settings
    with Session(engine) as db:
        cfg.admin_ids=db.scalar(select(User.id).where(User.username=="manager"))
    from pydantic import SecretStr
    cfg.smtp_host=cfg.smtp_user="localtest"
    cfg.smtp_password=SecretStr("test")
    out=[]
    monkeypatch.setattr("app.providers.send",lambda *args:out.append(args[-1]))
    assert a.post(API+"/auth/code",json=target).is_success
    payload=dict(target,password=creds["password"],code=out.pop())
    assert a.post(API+"/auth/verify",json=payload).is_success
    assert a.post(API+"/auth/verify",json=payload).status_code==400
    assert new().post(API+"/auth/login",json=dict(creds,username=target["address"])).is_success
    assert "example.org" not in a.get(API+"/admin").text
    assert a.post(API+"/admin",json=dict(password=creds["password"],action="suspend",username="normaluser")).is_success
    assert b.get(API+"/me").status_code==401


def test_video_owner(lab):
    import av, io
    new,_=lab
    a,b=new(),new()
    auth(a,credentials("uploader"))
    auth(b,credentials("guest2"))
    buf=io.BytesIO()
    with av.open(buf,"w",format="mp4") as output:
        track=output.add_stream("libx264",rate=25)
        track.codec_context.width=track.codec_context.height=64
        frame=av.VideoFrame(64,64,"yuv420p")
        for plane in frame.planes:
            plane.update(bytes(plane.buffer_size))
        for packet in track.encode(frame)+track.encode():
            output.mux(packet)
    path=API+"/me/assets"
    res=a.post(path,content=buf.getvalue(),headers={"content-type":"video/mp4"})
    assert res.is_success,res.text
    url=path+"/"+res.json()["id"]
    assert a.get(url).content==buf.getvalue()
    assert b.get(url).status_code==404
    assert a.delete(path).json()["removed"]==1
    assert a.get(url).status_code==404
