from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_settings
from .routers import auth, chat, config, health, me

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    docs_url="/docs",
    redoc_url=None,
)

MAX_BODY_BYTES = 1_000_000


@app.middleware("http")
async def request_guard(request: Request, call_next):
    length = request.headers.get("content-length")
    if length:
        try:
            if int(length) > MAX_BODY_BYTES:
                return JSONResponse(
                    status_code=413,
                    content={"detail": "Request body is too large."},
                )
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length."})
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if request.url.path.startswith("/v1/") or request.url.path == "/healthz":
        response.headers.setdefault("Cache-Control", "no-store")
    return response


if settings.allowed_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Elpis-Client"],
        expose_headers=["Retry-After"],
    )
else:
    # Chrome extension IDs are 32 characters from a-p. This accepts unpacked
    # dev extensions and the published extension without a rebuild. The local
    # preview origins are only for the unbuilt web preview during development.
    preview_origins = (
        ["http://127.0.0.1:4173", "http://localhost:4173"] if settings.auth_mode == "token" else []
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=preview_origins,
        allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Elpis-Client"],
        expose_headers=["Retry-After"],
    )

app.include_router(health.router)
app.include_router(config.router)
app.include_router(auth.router)
app.include_router(me.router)
app.include_router(chat.router)


@app.get("/")
def root() -> dict:
    return {"name": settings.app_name, "version": settings.app_version, "docs": "/docs"}
