import { useEffect, useState } from "react";
import { renderMarkdown } from "@a2ui/markdown-it";

import { openExternal } from "@/lib/external";

export function Markdown({ text }: { text: string }) {
  const [html, setHtml] = useState("");

  useEffect(() => {
    let alive = true;
    renderMarkdown(text)
      .then((result) => {
        if (alive) setHtml(result);
      })
      .catch(() => {
        if (alive) setHtml("");
      });
    return () => {
      alive = false;
    };
  }, [text]);

  return (
    <div
      className="ec-markdown"
      onClick={(event) => {
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest("a");
        if (!anchor) return;
        const href = anchor.getAttribute("href");
        if (!href) return;
        event.preventDefault();
        openExternal(href);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
