from pathlib import Path
from pydantic import SecretStr, Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, create_engine, event

BASE = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE / ".env", extra="ignore")
    mysql_user: str = "world_app"
    mysql_database: str = "personal_world"
    mysql_port: int = 3307
    mysql_host: str = "127.0.0.1"
    admin_ids: str = ""
    wx_appid: str = ""
    wx_secret: SecretStr = SecretStr("")
    wx_callback: str = ""
    sms_id: str = ""
    sms_secret: SecretStr = SecretStr("")
    sms_app: str = ""
    sms_template: str = ""
    sms_sign: str = ""
    smtp_host: str = ""
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    mysql_password: SecretStr = Field(min_length=24)
    session_secret: SecretStr = Field(min_length=32)
    allowed_origins: str
    secure_cookie: bool = True

    @property
    def url(self):
        return URL.create("mysql+pymysql", self.mysql_user, self.mysql_password.get_secret_value(),
                          self.mysql_host, self.mysql_port, self.mysql_database,
                          query={"charset": "utf8mb4"})

    @property
    def cookie(self):
        return "__Host-world" if self.secure_cookie else "world_local"


def connect(url):
    if str(url).startswith("sqlite"):
        engine = create_engine(url, hide_parameters=True)
        @event.listens_for(engine, "connect")
        def foreign_keys(connection, _):
            connection.execute("PRAGMA foreign_keys=ON")
        return engine
    return create_engine(url, pool_pre_ping=True, pool_recycle=1800,
                         isolation_level="READ COMMITTED", hide_parameters=True)
