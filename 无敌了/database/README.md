# 个人世界数据库 · 本地全栈版

![当前 ER 图](./schema.svg)

数据库使用 MySQL 8.4，默认字符集 utf8mb4。上图可由 [Graphviz 源文件](./schema.dot) 渲染。图中 PK 是主键，FK 是外键，UQ 是唯一约束。当前 28 张业务表，另有 Alembic 版本表。注册事务为每位用户创建五条一对一的初始记录。所有引用用户的外键均设置 ON DELETE CASCADE。

## 已落库字段

| 表名 | 字段、约束与用途 |
| --- | --- |
| users | id 为 UUID 的 32 位十六进制主键。username 统一小写并唯一。password_hash 为包含盐和参数的 Argon2id 编码结果。recovery_digest 为恢复码的 HMAC。created_at、last_login 为 UTC 时间戳，单位为秒 |
| user_sessions | id 是公开给本人管理设备的记录编号，与 Cookie 凭证分开。user_id 为外键。token_digest 为唯一 HMAC。device 仅保留浏览器类别。created_at、expires_at 为创建及到期时间。索引覆盖过期时间及用户与过期时间的组合 |
| user_profiles | user_id 同时为主键和外键。nickname 为空或最多 48 字。version 用于乐观锁。updated_at 为修改时间 |
| privacy_settings | user_id 为主外键。visibility 支持 private、public、link、allowlist，当前只有 private 生效，没有对外发布接口 |
| user_preferences | user_id 为主外键。settings 为个性化 JSON，初始为空对象 |
| avatars | user_id 为主外键。template 保存角色模板标识，settings 为独立配置。共享 GLB 保存在前端资源目录 |
| rooms | user_id 为主外键。template 保存户型模板标识，changes 保存户型、墙地面、站位、观察模式和更新时间，version 为版本号 |
| audit_logs | id 为事件主键，user_id 和 created_at 各有索引，event 记录注册、登录、退出、撤销或改密等事件类型。没有密码、原始设备标识和位置。每小时清理超过 30 天的记录 |
| auth_limits | bucket 为动作、时间窗和来源或用户名的 HMAC 主键，hits 为计数，expires_at 有索引。无明文 IP 或账号。此表独立于用户生命周期，匿名失败计数在过期后清理 |

实施第四阶段的[迁移 afff81972d71](../backend/migrations/versions/afff81972d71_resume_content.py)新增以下表。首次保存建立记录，后续在同一事务内更新，注销账户级联清理。

| 表名 | 字段与用途 |
| --- | --- |
| resumes | user_id 主外键，revision 为并发版本，fields 存基本信息和播放、外观偏好，updated_at 为更新时间 |
| quotes、resume_experiences、skills、contact_methods | user_id、sort_order 复合主键，fields 保存经过校验的行内容 |
| project_categories、projects | 类别由 user_id 和 category 共同定义，作品以复合外键关联本账户类别 |
| project_media | 以 user_id 和 project_order 关联本账户作品，sort_order 为 0 表示封面，后续依次为截图 |

第五阶段的[迁移 15a37c158c8b](../backend/migrations/versions/15a37c158c8b_room_saves.py)新增两张表。当前家具、小屋、人物设置和版本快照在同一事务中更新。

| 表名 | 字段与用途 |
| --- | --- |
| room_furniture | user_id、furniture_id 联合主键，sort_order 保留顺序，fields 存家具种类、坐标、尺寸、角度、颜色、挂墙参数等 |
| room_versions | user_id、version 联合主键。snapshot 保存完整逻辑配置，created_at 为 UTC 秒，label 非空表示具名副本。没有模型或纹理二进制文件 |

## 初始化与维护

进入 backend 目录，按[运行指南](../docs/本地账户系统.md)准备虚拟环境和 .env。Compose 首次启动时在专用卷内初始化库及非 root 应用用户。表结构由[迁移 640db5bf7c60](../backend/migrations/versions/640db5bf7c60_account_spaces.py)建立。后端启动时不自动建表。

```sh
python init_local.py
docker compose up -d --wait
alembic upgrade head
alembic current
alembic check
```

数据库连接由 app/config.py 构造，服务使用 127.0.0.1 上的 3307 端口。保留 backend/.env 和数据卷。应用账号在本地开发库中可执行迁移，线上应分出仅供迁移的账号。不要把本地卷、数据库导出或 .env 发给队友。

## 存储、发布与身份

[迁移 cb48e732121c](../backend/migrations/versions/cb48e732121c_sharing_assets_identity.py) 增加以下九张表。

|表|约束与字段|
|---|---|
|user_assets|id 主键，user_id 所有者，size 字节，mime 类型，data 私有二进制，created_at 上传时间|
|resume_backups|user_id 与 revision 联合主键，document 草稿快照，created_at 时间|
|page_publications|user_id 主键，revision 来源版本，document 访客快照，views 本次发布计数，created_at 时间|
|page_grants|user_id 和 viewer 均引用用户 ID，组合唯一。删除任一方撤销授权|
|share_links|user_id 主键，token 为密钥摘要，expires 为截止时间。撤销删除行|
|user_identities|user_id 和 kind 联合主键，fingerprint 唯一身份摘要，masked 脱敏提示|
|verification_codes|key 用途索引，value 验证摘要或临时会话编号，attempts 失败限制，expires 有效期|
|account_controls|user_id 主键，suspended 暂停账户，blocked 禁止发布|
|site_settings|id 为 1 的配置行，config 保存公共模板参数与公告|
