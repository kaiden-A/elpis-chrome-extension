import { browser } from "wxt/browser";

export function openExternal(url: string): void {
  const parsed = safeUrl(url);
  if (!parsed) return;
  try {
    if (typeof browser !== "undefined" && browser.tabs?.create) {
      void browser.tabs.create({ url: parsed });
      return;
    }
  } catch {
    // Fall through to window.open for a browser preview.
  }
  window.open(parsed, "_blank", "noopener,noreferrer");
}

export function safeUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function domainOf(value: string | undefined): string {
  const url = safeUrl(value);
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
