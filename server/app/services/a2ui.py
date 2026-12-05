from __future__ import annotations

import json
import logging
import uuid
from dataclasses import dataclass
from typing import Any

from a2ui.constants import DEFAULT_PROGRESSIVE_KEYS
from a2ui.core import A2uiError
from a2ui.inference_formats import DirectJsonFormatFactory, to_message_models
from a2ui.processor import A2uiGenerator, A2uiRequestProcessor, CatalogConfig

from ..config import Settings

log = logging.getLogger(__name__)


class A2uiConfigError(RuntimeError):
    """The renderer and the server do not share a catalog."""


@dataclass
class A2uiRuntime:
    generator: A2uiGenerator
    catalog_id: str
    prompt_snippet: str

    @property
    def default_capabilities(self) -> dict[str, Any]:
        return {"1.0": {"supportedCatalogIds": [self.catalog_id]}}

    def create_processor(self, capabilities: dict[str, Any] | None) -> A2uiRequestProcessor:
        caps = capabilities or self.default_capabilities
        try:
            return self.generator.create_processor(caps)
        except A2uiError as exc:
            log.warning("A2UI catalog negotiation failed: %s", exc)
            raise A2uiConfigError(
                "This extension and server do not share an A2UI catalog. Update the extension."
            ) from exc


_runtime: A2uiRuntime | None = None


def _load_examples(settings: Settings) -> list[list[Any]] | None:
    folder = settings.catalog_file.parent / "examples"
    if not folder.is_dir():
        return None
    examples: list[list[Any]] = []
    for path in sorted(folder.glob("*.json")):
        try:
            examples.append(to_message_models(json.loads(path.read_text(encoding="utf-8"))))
        except Exception:  # noqa: BLE001 - a bad example is reported below
            log.exception("Could not load A2UI example %s", path.name)
            return None
    return examples or None


def get_runtime(settings: Settings) -> A2uiRuntime:
    global _runtime
    if _runtime is not None:
        return _runtime

    config = CatalogConfig.from_path(str(settings.catalog_file))
    examples = _load_examples(settings)
    factory = DirectJsonFormatFactory(progressive_keys=DEFAULT_PROGRESSIVE_KEYS)
    catalog_id = config.transformed_catalog.catalog_id
    capabilities = {"1.0": {"supportedCatalogIds": [catalog_id]}}
    try:
        generator = A2uiGenerator([config], examples=examples, inference_format_factory=factory)
        probe = generator.create_processor(capabilities)
    except Exception:  # noqa: BLE001 - chat must still work if an example drifts
        log.exception("A2UI examples failed validation; continuing without them")
        generator = A2uiGenerator([config], inference_format_factory=factory)
        probe = generator.create_processor(capabilities)

    _runtime = A2uiRuntime(
        generator=generator,
        catalog_id=catalog_id,
        prompt_snippet=probe.prompt_snippet,
    )
    log.info(
        "Loaded A2UI catalog %s with %s examples (%s chars of prompt)",
        catalog_id,
        len(examples or []),
        len(_runtime.prompt_snippet),
    )
    return _runtime


def reset_runtime() -> None:
    global _runtime
    _runtime = None


def _replace_surface_ids(value: Any, mapping: dict[str, str]) -> Any:
    if isinstance(value, dict):
        updated: dict[str, Any] = {}
        for key, item in value.items():
            if key == "surfaceId" and isinstance(item, str):
                if item not in mapping:
                    mapping[item] = f"s_{uuid.uuid4().hex[:12]}"
                updated[key] = mapping[item]
            else:
                updated[key] = _replace_surface_ids(item, mapping)
        return updated
    if isinstance(value, list):
        return [_replace_surface_ids(item, mapping) for item in value]
    return value


def serialize_messages(
    messages: list[Any],
    *,
    surface_map: dict[str, str],
) -> list[dict[str, Any]]:
    """Convert A2UI models to wire dictionaries with turn-unique surface ids."""
    output: list[dict[str, Any]] = []
    for message in messages:
        if hasattr(message, "model_dump"):
            data = message.model_dump(by_alias=True, exclude_unset=True)
        else:
            data = dict(message)
        data.setdefault("version", "1.0")
        output.append(_replace_surface_ids(data, surface_map))
    return output


def describe_error(error: BaseException) -> str:
    text = str(error).strip() or error.__class__.__name__
    return text[:600]


def dump_for_log(value: object) -> str:
    try:
        return json.dumps(value, ensure_ascii=False)[:2000]
    except (TypeError, ValueError):
        return str(value)[:2000]
