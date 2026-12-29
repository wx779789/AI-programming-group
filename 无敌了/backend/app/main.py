import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .api import router
from .room import router as room_router
from .resume import router as resume_router
from .config import BASE, Settings, connect
from .models import User
from .security import cleanup


def create_app(settings=None, engine=None):
    settings = settings or Settings()
    engine = engine if engine is not None else connect(settings.url)

    def purge():
        with Session(engine) as db, db.begin():
            cleanup(db)

    async def periodic():
        while True:
            await asyncio.sleep(3600)
            with suppress(SQLAlchemyError):
                await asyncio.to_thread(purge)

    @asynccontextmanager
    async def lifecycle(_app):
        await asyncio.to_thread(purge)
        task = asyncio.create_task(periodic())
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            engine.dispose()

    api = FastAPI(title="个人世界 · 账户 API", version="0.1.0", lifespan=lifecycle,
                  docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
    api.state.engine = engine
    api.state.settings = settings
    api.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "[::1]"])

    @api.middleware("http")
    async def headers(req: Request, call_next):
        if req.method in ("POST", "PATCH", "DELETE", "PUT"):
            size = req.headers.get("content-length", "0" if "transfer-encoding" not in req.headers else "")
            maximum = 12 * 1024 * 1024 if req.url.path == "/api/v1/me/resume" and req.method == "PUT" else 8192
            if req.url.path in ("/api/v1/me/room", "/api/v1/me/room/validate"):
                maximum = 256 * 1024
            video = req.url.path == "/api/v1/me/assets" and req.method == "POST"
            if video:
                maximum = 16 * 1024 * 1024
            if "transfer-encoding" in req.headers or not size.isdecimal() or len(size) > 8 or int(size) > maximum:
                return JSONResponse({"detail": "请求体大小无效"}, status_code=413)
            if not video and size != "0" and req.headers.get("content-type", "").split(";")[0] != "application/json":
                return JSONResponse({"detail": "只接受 JSON"}, status_code=415)
        resp = await call_next(req)
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "no-referrer"
        resp.headers["X-Frame-Options"] = "DENY"
        if req.url.path == "/account.html" or req.url.path.startswith("/u/"):
            resp.headers["Content-Security-Policy"] = (
                "default-src 'self'; frame-ancestors 'none'; base-uri 'self'; "
                "form-action 'self'; object-src 'none'; img-src 'self' data: blob:; "
                "script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
                "media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' blob:")
        return resp

    @api.exception_handler(RequestValidationError)
    async def invalid(_req, _exc):
        # 不返回 Pydantic 的 input，避免回显密码或恢复码。
        return JSONResponse({"detail": "请检查输入格式、长度和必填项"}, status_code=422)

    @api.exception_handler(SQLAlchemyError)
    async def unavailable(_req, _exc):
        return JSONResponse({"detail": "数据库暂不可用，请稍后重试"}, status_code=503)

    @api.get("/api/health")
    def health():
        with engine.connect() as conn:
            conn.execute(select(User.id).limit(1))
        return {"status": "ok", "database": engine.dialect.name}

    api.include_router(router)
    api.include_router(resume_router)
    api.include_router(room_router)
    from .space import router as space
    api.include_router(space)
    from .providers import router as providers
    api.include_router(providers)
    dist = BASE.parent / "dist"
    if (dist / "account.html").is_file():
        from fastapi.responses import FileResponse
        @api.get("/api/tv", include_in_schema=False)
        def tv_status():
            return {"available": any((base / "videos/tv.mp4").is_file()
                                     for base in (BASE.parent / "public", dist))}

        @api.api_route("/videos/tv.mp4", methods=["GET", "HEAD"], include_in_schema=False)
        def television():
            source = BASE.parent / "public/videos/tv.mp4"
            if not source.is_file():
                source = dist / "videos/tv.mp4"
            if not source.is_file():
                return JSONResponse({"detail": "影片尚未放入"}, status_code=404)
            return FileResponse(source, media_type="video/mp4")

        @api.get("/u/{username}", include_in_schema=False)
        def visit(username: str):
            return FileResponse(dist / "visit.html")
        api.mount("/", StaticFiles(directory=dist, html=True))
    return api
