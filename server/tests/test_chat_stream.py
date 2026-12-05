from __future__ import annotations

import json

import httpx
import pytest
import respx
from httpx import ASGITransport

from app.config import Settings, get_settings
from app.main import app

CATALOG_ID = "https://elpis.app/a2ui/catalog/v1"


def settings_override() -> Settings:
    return Settings(  # pyright: ignore[reportCallIssue]
        _env_file=None,  # pyright: ignore[reportCallIssue]
        auth_mode="token",
        extension_token="test-token",
        elpis_url="https://elpis.test",
        elpis_agent_id="agent_test",
        elpis_agent_api_key="test-key",
    )


@pytest.fixture(autouse=True)
def override_settings():
    app.dependency_overrides[get_settings] = settings_override
    yield
    app.dependency_overrides.clear()


def _sse(*chunks: str) -> bytes:
    return "".join(f"data: {chunk}\n\n" for chunk in chunks).encode()


def _assistant_text(text: str) -> str:
    return json.dumps({"choices": [{"delta": {"content": text}}]})


@respx.mock
async def test_chat_streams_text_and_a2ui() -> None:
    quiz = {
        "version": "1.0",
        "createSurface": {
            "surfaceId": "quiz",
            "catalogId": CATALOG_ID,
            "components": [
                {
                    "id": "root",
                    "component": "Quiz",
                    "title": "Quick check",
                    "questions": [
                        {
                            "prompt": "What is 2 + 2?",
                            "options": ["3", "4"],
                            "correctIndex": 1,
                            "explanation": "Two plus two is four.",
                        }
                    ],
                }
            ],
        },
    }
    model_text = "Here is a quick check.\n<a2ui-json>\n" + json.dumps([quiz]) + "\n</a2ui-json>"
    respx.post("https://elpis.test/api/agents/v1/chat/completions").mock(
        return_value=httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            content=_sse(_assistant_text(model_text), "[DONE]"),
        )
    )

    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/chat",
            headers={"Authorization": "Bearer test-token"},
            json={
                "message": "Quiz me",
                "conversationId": "conv_test",
                "messageId": "msg_test",
                "rendererCapabilities": {
                    "1.0": {"supportedCatalogIds": [CATALOG_ID]},
                },
            },
        )

    assert response.status_code == 200
    assert "event: meta" in response.text
    assert "event: text" in response.text
    assert "event: a2ui" in response.text
    assert "event: done" in response.text
    assert '"component": "Quiz"' in response.text
    assert '"surfaceId": "quiz"' not in response.text
    assert "s_" in response.text


async def test_chat_requires_auth() -> None:
    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post("/v1/chat", json={"message": "Hi"})
    assert response.status_code == 401


async def test_config_is_public() -> None:
    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/v1/config")
    assert response.status_code == 200
    body = response.json()
    assert body["authMode"] == "token"
    assert body["catalogId"] == CATALOG_ID
