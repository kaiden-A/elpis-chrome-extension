# Elpis Copilot API

FastAPI backend for the Elpis Copilot Chrome extension. It owns the Elpis API
key, the A2UI catalog and prompt contract, page-context sanitization, and the
extension auth boundary.

## Local development

```bash
cd server
cp .env.example .env        # then fill in the Elpis values
uv sync
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8787
```

The extension talks to `http://127.0.0.1:8787` by default.

`AUTH_MODE=token` is the local mode: the extension sends the value of
`EXTENSION_TOKEN` as a bearer token. When the hosted release lands,
`AUTH_MODE=zitadel` replaces it with a Zitadel OIDC session token.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | no | health and configuration summary |
| GET | `/v1/config` | no | auth mode, catalog ID, public limits |
| GET | `/v1/me` | yes | the current principal |
| POST | `/v1/chat` | yes | SSE chat turn |
| POST | `/v1/actions` | yes | SSE A2UI action turn |

## Checks

```bash
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run pyright
```
