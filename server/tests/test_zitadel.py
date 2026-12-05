from __future__ import annotations

import base64
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from httpx import ASGITransport

from app.config import Settings, get_settings
from app.main import app
from app.services.zitadel import (
    ZitadelClient,
    ZitadelError,
    create_session,
    make_auth_attempt,
    read_auth_attempt,
    read_session,
)

SECRET = "test-secret-" * 4
REDIRECT = "https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/"


def zitadel_settings() -> Settings:
    return Settings(  # pyright: ignore[reportCallIssue]
        _env_file=None,  # pyright: ignore[reportCallIssue]
        auth_mode="zitadel",
        app_secret=SECRET,
        zitadel_issuer="https://id.test",
        zitadel_client_id="client-1",
        zitadel_redirect_uri=REDIRECT,
    )


@pytest.fixture(autouse=True)
def override_settings():
    app.dependency_overrides[get_settings] = zitadel_settings
    yield
    app.dependency_overrides.clear()


def test_session_round_trip() -> None:
    settings = zitadel_settings()
    token = create_session(settings, subject="user-1", email="a@example.com", name="A")
    claims = read_session(settings, token)
    assert claims["sub"] == "user-1"
    assert claims["email"] == "a@example.com"
    assert claims["name"] == "A"


def test_session_rejects_tampering() -> None:
    settings = zitadel_settings()
    token = create_session(settings, subject="user-1", email=None, name=None)
    with pytest.raises(ZitadelError):
        read_session(settings, token[:-2] + "xx")


def test_auth_attempt_round_trip() -> None:
    settings = zitadel_settings()
    token = make_auth_attempt(
        settings,
        state="state",
        nonce="nonce",
        code_verifier="verifier",
        redirect_uri=REDIRECT,
    )
    claims = read_auth_attempt(settings, token)
    assert claims["state"] == "state"
    assert claims["code_verifier"] == "verifier"


async def test_auth_start_and_exchange(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_discovery(self: ZitadelClient) -> dict:
        return {
            "authorization_endpoint": "https://id.test/oauth/v2/authorize",
            "token_endpoint": "https://id.test/oauth/v2/token",
            "jwks_uri": "https://id.test/oauth/v2/keys",
            "id_token_signing_alg_values_supported": ["RS256"],
        }

    async def fake_exchange(self: ZitadelClient, **kwargs) -> dict:
        assert kwargs["redirect_uri"] == REDIRECT
        return {"id_token": "fake-id-token"}

    async def fake_verify(self: ZitadelClient, id_token: str, *, nonce: str) -> dict:
        assert id_token == "fake-id-token"
        return {"sub": "user-1", "email": "a@example.com", "name": "A", "nonce": nonce}

    monkeypatch.setattr(ZitadelClient, "discovery", fake_discovery)
    monkeypatch.setattr(ZitadelClient, "exchange_code", fake_exchange)
    monkeypatch.setattr(ZitadelClient, "verify_id_token", fake_verify)

    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        start = await client.post("/v1/auth/start", json={})
        assert start.status_code == 200
        started = start.json()
        auth_url = started["authUrl"]
        query = parse_qs(urlparse(auth_url).query)
        state = query["state"][0]
        assert query["redirect_uri"][0] == REDIRECT
        assert query["code_challenge_method"][0] == "S256"

        exchange = await client.post(
            "/v1/auth/exchange",
            json={"authId": started["authId"], "code": "code-1", "state": state},
        )
        assert exchange.status_code == 200
        body = exchange.json()
        assert body["token"].startswith("sess_")
        assert body["user"]["id"] == "user-1"

        me = await client.get(
            "/v1/me",
            headers={"Authorization": f"Bearer {body['token']}"},
        )
        assert me.status_code == 200
        assert me.json()["email"] == "a@example.com"


async def test_auth_start_rejects_unknown_redirect() -> None:
    def no_fixed_redirect() -> Settings:
        return Settings(  # pyright: ignore[reportCallIssue]
            _env_file=None,  # pyright: ignore[reportCallIssue]
            auth_mode="zitadel",
            app_secret=SECRET,
            zitadel_issuer="https://id.test",
            zitadel_client_id="client-1",
            zitadel_redirect_uri="",
        )

    app.dependency_overrides[get_settings] = no_fixed_redirect
    transport = ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/v1/auth/start",
            json={"redirectUri": "https://evil.example/callback"},
        )
    assert response.status_code == 400


def test_pkce_challenge_is_base64url() -> None:
    from app.services.zitadel import create_pkce_pair

    verifier, challenge = create_pkce_pair()
    assert len(verifier) >= 43
    assert "=" not in challenge
    base64.urlsafe_b64decode(challenge + "=" * (-len(challenge) % 4))
