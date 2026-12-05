from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class PageTable(BaseModel):
    caption: str = ""
    rows: list[list[str | int | float]] = Field(default_factory=list)


class PageContext(BaseModel):
    url: str = ""
    title: str = ""
    selection: str = ""
    text: str = ""
    tables: list[PageTable] = Field(default_factory=list)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str

    @field_validator("content")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()


class ChatRequest(BaseModel):
    conversationId: str = ""
    messageId: str = ""
    message: str
    mode: Literal["auto", "answer", "quiz", "analyze", "plan"] = "auto"
    history: list[ChatMessage] = Field(default_factory=list)
    page: PageContext | None = None
    rendererCapabilities: dict[str, Any] | None = None

    @field_validator("message")
    @classmethod
    def _message_not_empty(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("message must not be empty")
        return value


class ActionRequest(BaseModel):
    conversationId: str = ""
    surfaceId: str = ""
    action: dict
    history: list[ChatMessage] = Field(default_factory=list)
    page: PageContext | None = None
    rendererCapabilities: dict[str, Any] | None = None


class MeResponse(BaseModel):
    id: str
    kind: Literal["local", "user"]
    email: str | None = None
    name: str | None = None


class PublicConfig(BaseModel):
    authMode: Literal["token", "zitadel"]
    catalogId: str
    appVersion: str
    limits: dict[str, int]
    zitadel: dict[str, str] | None = None
