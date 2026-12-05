from __future__ import annotations

from app.config import Settings
from app.services.a2ui import get_runtime, reset_runtime, serialize_messages


def settings() -> Settings:
    return Settings(_env_file=None)  # pyright: ignore[reportCallIssue]


def test_catalog_and_examples_load() -> None:
    reset_runtime()
    runtime = get_runtime(settings())
    assert runtime.catalog_id == "https://elpis.app/a2ui/catalog/v1"
    assert "cell biology" in runtime.prompt_snippet.lower()
    assert "Quiz" in runtime.prompt_snippet
    assert "DataTable" in runtime.prompt_snippet
    assert len(runtime.prompt_snippet) > 20_000


def test_serialize_rewrites_surface_ids() -> None:
    from a2ui.inference_formats import to_message_models

    payload = to_message_models(
        [
            {
                "version": "1.0",
                "createSurface": {
                    "surfaceId": "main",
                    "catalogId": "https://elpis.app/a2ui/catalog/v1",
                    "components": [{"id": "root", "component": "Text", "text": "hello"}],
                },
            }
        ]
    )
    surface_map: dict[str, str] = {}
    out = serialize_messages(payload, surface_map=surface_map)
    assert out[0]["version"] == "1.0"
    assert out[0]["createSurface"]["surfaceId"] != "main"
    assert out[0]["createSurface"]["surfaceId"].startswith("s_")
    assert surface_map["main"] == out[0]["createSurface"]["surfaceId"]
