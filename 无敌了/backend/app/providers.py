"""外部身份只保存带密钥的索引和脱敏提示，验证码失败次数独立提交。"""
import json
import re
import secrets
import smtplib
from email.message import EmailMessage
from urllib.parse import urlencode
from urllib.request import urlopen

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import Field, SecretStr
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models as m
from .api import DB, Owner, Payload, Confirm, Password, confirm, rotate, snapshot
from .security import audit, check_origin, digest, hasher, identify, ip_limit, issue, limit

router=APIRouter(prefix="/api/v1")


@router.get("/providers")
def available(req:Request):
    c=req.app.state.settings
    return {"phone":bool(c.sms_id and c.sms_secret.get_secret_value() and c.sms_app and c.sms_template and c.sms_sign),
            "email":bool(c.smtp_host and c.smtp_user and c.smtp_password.get_secret_value()),
            "wechat":bool(c.wx_appid and c.wx_secret.get_secret_value() and c.wx_callback.startswith("https://"))}


def require(req,kind):
    if not available(req).get(kind):
        raise HTTPException(503,"服务暂未开通")


class Target(Payload):
    address:str=Field(max_length=96)
    purpose:str=Field(pattern="^(login|bind|reset)$")


class Code(Target):
    code:SecretStr=Field(min_length=6,max_length=6)
    password:SecretStr|None=Field(default=None,max_length=128)
    new_password:Password|None=None


def contact(data,req,db):
    address=data.address.lower().strip()
    if re.fullmatch(r"1[3-9][0-9]{9}",address):
        kind="phone"
    elif re.fullmatch(r"[a-z0-9._+-]+@[a-z0-9.-]+[.][a-z]{2,}",address):
        kind="email"
    else:
        raise HTTPException(422,"请使用中国大陆手机号或有效邮箱")
    require(req,kind)
    owner=identify(req,db) if data.purpose=="bind" else None
    key=digest(req,"code",address+":"+data.purpose+":"+(owner.user.id if owner else ""))
    return kind,address,owner,key


def send(cfg,kind,address,code):
    if kind=="email":
        msg=EmailMessage()
        msg["Subject"]="个人世界 · 身份验证"
        msg["From"]=cfg.smtp_user
        msg["To"]=address
        msg.set_content("验证码为 "+code+"，5 分钟内有效。请勿转发。")
        with smtplib.SMTP_SSL(cfg.smtp_host,465,timeout=10) as server:
            server.login(cfg.smtp_user,cfg.smtp_password.get_secret_value())
            server.send_message(msg)
        return
    from tencentcloud.common.credential import Credential
    from tencentcloud.sms.v20210111 import sms_client, models
    client=sms_client.SmsClient(Credential(cfg.sms_id,cfg.sms_secret.get_secret_value()),"ap-guangzhou")
    payload=models.SendSmsRequest()
    payload.from_json_string(json.dumps(dict(PhoneNumberSet=["+86"+address],SignName=cfg.sms_sign,
        SmsSdkAppId=cfg.sms_app,TemplateId=cfg.sms_template,TemplateParamSet=[code,"5"])))
    if client.SendSms(payload).SendStatusSet[0].Code!="Ok":
        raise ValueError()


@router.post("/auth/code",dependencies=[Depends(check_origin)])
def request_code(data:Target,req:Request,db:DB):
    kind,address,_,key=contact(data,req,db)
    ip_limit(req,"otp",12)
    limit(req,"otp-day",address,8,86400)
    limit(req,"otp-minute",address,1,60)
    limit(req,"outbound","global",100,86400)
    code=f"{secrets.randbelow(1000000):06}"
    db.merge(m.Challenge(key=key,value=digest(req,key,code),expires=m.now()+300,attempts=0))
    db.flush()
    try:
        send(req.app.state.settings,kind,address,code)
    except Exception:
        raise HTTPException(503,"暂时无法发送验证码") from None
    return {"seconds":60}


def consume(req,key,value):
    ok=False
    with Session(req.app.state.engine) as db,db.begin():
        row=db.get(m.Challenge,key,with_for_update=True)
        if row and row.expires>m.now() and row.attempts<5:
            row.attempts+=1
            ok=secrets.compare_digest(row.value,digest(req,key,value))
            if ok:
                db.delete(row)
    if not ok:
        raise HTTPException(400,"验证失败或凭证已过期")


def linked(db,req,kind,address):
    return db.scalar(select(m.IdentityLink).where(
        m.IdentityLink.fingerprint==digest(req,kind,address)).with_for_update())


def resolve(db,req,kind,address,owner=None,password=None):
    link=linked(db,req,kind,address)
    if link:
        if owner and owner.user.id!=link.user_id:
            raise HTTPException(409,"已绑定其他账户，不自动合并")
        return db.get(m.User,link.user_id,with_for_update=True)
    if owner:
        user=owner.user
    else:
        if kind!="wechat" and (not password or len(password.get_secret_value())<15):
            raise HTTPException(422,"首次登录请先设置至少 15 位密码")
        user=m.User(username="world_"+secrets.token_hex(6),password_hash=hasher.hash(
            password.get_secret_value() if password else secrets.token_urlsafe(32)),
            recovery_digest=digest(req,"recovery",secrets.token_urlsafe(32)))
        db.add(user)
        db.flush()
        db.add_all(cls(user_id=user.id) for cls in [m.Profile,m.Privacy,m.Avatar,m.Room,m.Preferences])
    mask=address[:3]+"****"+address[-4:] if kind=="phone" else address[:1]+"***@"+address.split("@")[1] if kind=="email" else "已授权"
    db.merge(m.IdentityLink(user_id=user.id,kind=kind,fingerprint=digest(req,kind,address),masked=mask))
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409,"身份绑定冲突") from None
    audit(db,user,"bind_"+kind)
    return user


@router.post("/auth/verify",dependencies=[Depends(check_origin)])
def verify_code(data:Code,req:Request,response:Response,db:DB):
    kind,address,owner,key=contact(data,req,db)
    ip_limit(req,"verify",40)
    if owner:
        confirm(req,Confirm(password=data.password or SecretStr("-")),owner.user)
    consume(req,key,data.code.get_secret_value())
    if data.purpose=="reset":
        link=linked(db,req,kind,address)
        if not link or not data.new_password:
            raise HTTPException(400,"未绑定或未设置新密码")
        user=db.get(m.User,link.user_id,with_for_update=True)
        audit(db,user,"otp_reset")
        return {"recovery_code":rotate(req,db,user,data.new_password)}
    user=resolve(db,req,kind,address,owner,data.new_password)
    if owner:
        return {"ok":True}
    return snapshot(db,issue(db,req,response,user,False))


@router.delete("/me/identities/{kind}")
def unlink(kind:str,data:Confirm,req:Request,db:DB,auth:Owner):
    confirm(req,data,auth.user)
    row=db.get(m.IdentityLink,(auth.user.id,kind))
    if not row:
        raise HTTPException(404,"未绑定")
    db.delete(row)
    audit(db,auth.user,"unlink_"+kind)
    return {"ok":True}


class Wechat(Payload):
    password:SecretStr|None=None


@router.post("/auth/wechat",dependencies=[Depends(check_origin)])
def start(data:Wechat,req:Request,response:Response,db:DB):
    require(req,"wechat")
    ip_limit(req,"wechat",20)
    owner=""
    if data.password:
        auth=identify(req,db)
        confirm(req,Confirm(password=data.password),auth.user)
        owner=auth.session.id
    cfg=req.app.state.settings
    state=secrets.token_hex(16)
    key=digest(req,"wx",state)
    nonce=secrets.token_urlsafe(24)
    db.add(m.Challenge(key=key,value=digest(req,key,nonce+owner),expires=m.now()+300))
    response.set_cookie("wx_state",nonce+"."+owner,max_age=300,httponly=True,secure=True,samesite="lax")
    return {"url":"https://open.weixin.qq.com/connect/qrconnect?"+urlencode(dict(
        appid=cfg.wx_appid,redirect_uri=cfg.wx_callback,response_type="code",scope="snsapi_login",state=state))+"#wechat_redirect"}


@router.get("/auth/wechat/callback")
def callback(req:Request,db:DB,state:str,code:str):
    require(req,"wechat")
    cfg=req.app.state.settings
    nonce,_,sid=req.cookies.get("wx_state","").partition(".")
    owner=identify(req,db) if sid else None
    consume(req,digest(req,"wx",state),nonce+(owner.session.id if owner else ""))
    try:
        params=urlencode(dict(appid=cfg.wx_appid,secret=cfg.wx_secret.get_secret_value(),code=code,grant_type="authorization_code"))
        with urlopen("https://api.weixin.qq.com/sns/oauth2/access_token?"+params,timeout=8) as result:
            openid=json.load(result)["openid"]
        if not openid:
            raise ValueError()
    except Exception:
        raise HTTPException(400,"微信授权失败，请重新登录") from None
    first=not owner and not linked(db,req,"wechat",openid)
    user=resolve(db,req,"wechat",openid,owner)
    response=RedirectResponse("/account.html",303)
    response.delete_cookie("wx_state")
    auth=issue(db,req,response,user,False)
    if first:
        user.recovery_digest="pending-wechat"
    if not owner and user.recovery_digest=="pending-wechat":
        db.merge(m.Challenge(key=digest(req,"setup",user.id),value=auth.session.id,expires=m.now()+900))
    return response


class Setup(Payload):
    password:Password


@router.post("/me/initial-password")
def initial_password(data:Setup,req:Request,db:DB,auth:Owner):
    pending=db.get(m.Challenge,digest(req,"setup",auth.user.id),with_for_update=True)
    if auth.user.recovery_digest!="pending-wechat" or not pending or pending.value!=auth.session.id or pending.expires<=m.now():
        raise HTTPException(403,"请重新通过微信登录")
    db.delete(pending)
    user=auth.user
    user.password_hash=hasher.hash(data.password.get_secret_value())
    code=secrets.token_urlsafe(24)
    user.recovery_digest=digest(req,"recovery",code)
    audit(db,user,"initial_password")
    return {"recovery_code":code}
