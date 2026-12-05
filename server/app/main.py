from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import chat, config, health, me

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
    # dev extensions and the published extension without a rebuild.
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^chrome-extension://[a-p]{32}$",
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Elpis-Client"],
        expose_headers=["Retry-After"],
    )

app.include_router(health.router)
app.include_router(config.router)
app.include_router(me.router)
app.include_router(chat.router)


@app.get("/")
def root() -> dict:
    return {"name": settings.app_name, "version": settings.app_version, "docs": "/docs"}
