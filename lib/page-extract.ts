import type { PageContext, PageTable } from "./types";

export type ExtractOptions = {
  includeTables: boolean;
};

/**
 * Runs inside the target page via chrome.scripting, so it must not reference
 * extension modules or React state.
 */
export function extractPageContext(options: ExtractOptions): PageContext {
  const selection = (window.getSelection()?.toString() ?? "").trim().slice(0, 8000);
  const source =
    document.querySelector("article, main, [role='main']") ??
    document.body ??
    document.documentElement;

  let text = "";
  try {
    const clone = source.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll(
        "script, style, noscript, svg, canvas, iframe, nav, header, footer, aside, form, input, textarea, select, button, [contenteditable='true'], [aria-hidden='true']",
      )
      .forEach((node) => node.remove());
    text = (clone.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 20000);
  } catch {
    text = "";
  }

  const tables: PageTable[] = [];
  if (options.includeTables) {
    for (const table of Array.from(document.querySelectorAll("table")).slice(0, 3)) {
      const rows: (string | number)[][] = [];
      for (const row of Array.from(table.rows).slice(0, 40)) {
        const cells = Array.from(row.cells)
          .slice(0, 12)
          .map((cell) => (cell as HTMLElement).innerText.trim().replace(/\s+/g, " "));
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length < 2) continue;
      const caption =
        (table.caption?.innerText ?? "").trim() ||
        (table.previousElementSibling?.textContent ?? "").trim().slice(0, 160);
      tables.push({ caption, rows });
    }
  }

  return {
    url: location.href,
    title: document.title,
    selection,
    text,
    tables,
  };
}
