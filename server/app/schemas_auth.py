from __future__ import annotations

from pydantic import BaseModel, Field

from .schemas import MeResponse


class AuthStartRequest(BaseModel):
    redirectUri: str = Field(default="", max_length=500)


class AuthStartResponse(BaseModel):
    authUrl: str
    authId: str


class AuthExchangeRequest(BaseModel):
    authId: str = Field(min_length=1, max_length=4000)
    code: str = Field(min_length=1, max_length=4000)
    state: str = Field(min_length=1, max_length=500)


class AuthSessionResponse(BaseModel):
    token: str
    user: MeResponse


class LogoutResponse(BaseModel):
    ok: bool = True
