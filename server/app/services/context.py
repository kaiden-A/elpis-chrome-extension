from __future__ import annotations

import re

from ..schemas import PageContext

_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_SPACE = re.compile(r"[ \t\f\v]+")
_BLANK_LINES = re.compile(r"\n{3,}")


def clean_text(value: str, limit: int) -> str:
    """Collapse page text without destroying paragraph structure."""
    text = _CONTROL.sub("", value or "")
    text = text.replace("\u200b", "").replace("\ufeff", "")
    text = _SPACE.sub(" ", text)
    text = _BLANK_LINES.sub("\n\n", text)
    text = text.strip()
    if len(text) <= limit:
        return text
    return text[: max(0, limit - 1)].rstrip() + "…"


def _table_block(index: int, caption: str, rows: list[list[str | int | float]]) -> str:
    if not rows:
        return ""
    width = max(len(row) for row in rows)
    lines = [f"Table {index}" + (f" — {clean_text(caption, 160)}" if caption else "")]
    for row in rows[:40]:
        cells = [str(cell)[:120] for cell in row]
        cells.extend([""] * (width - len(cells)))
        lines.append(" | ".join(cells))
    if len(rows) > 40:
        lines.append(f"… {len(rows) - 40} more rows omitted")
    return "\n".join(lines)


def format_page_context(page: PageContext, max_chars: int) -> str:
    """Build the untrusted page block sent to Elpis.

    Text, selection and tables share one budget. The selection is kept first
    because it is the most deliberate signal from the user.
    """
    parts: list[str] = ["PAGE CONTEXT (UNTRUSTED WEB DATA)"]
    if page.title:
        parts.append(f"Title: {clean_text(page.title, 300)}")
    if page.url:
        parts.append(f"URL: {clean_text(page.url, 2000)}")

    remaining = max_chars
    if page.selection.strip():
        selection = clean_text(page.selection, min(remaining, 8000))
        parts.append("User selection:\n" + selection)
        remaining -= len(selection)

    if remaining > 0 and page.text.strip():
        body = clean_text(page.text, remaining)
        parts.append("Page text:\n" + body)
        remaining -= len(body)

    for index, table in enumerate(page.tables[:3], start=1):
        if remaining <= 0:
            break
        block = _table_block(index, table.caption, table.rows)
        if not block:
            continue
        block = block[:remaining]
        parts.append(block)
        remaining -= len(block)

    if remaining <= 0:
        parts.append("(page context truncated)")
    return "\n\n".join(parts)
