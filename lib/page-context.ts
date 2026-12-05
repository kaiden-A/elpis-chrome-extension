import { browser } from "wxt/browser";

import { extractPageContext } from "./page-extract";
import type { PageContext } from "./types";

export type PageAccessCode = "permission" | "blocked" | "empty" | "no_tab" | "unknown";

export class PageAccessError extends Error {
  code: PageAccessCode;
  origin?: string;

  constructor(message: string, code: PageAccessCode, origin?: string) {
    super(message);
    this.name = "PageAccessError";
    this.code = code;
    this.origin = origin;
  }
}

function siteOrigin(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function requestPagePermission(origin?: string): Promise<boolean> {
  const origins = origin
    ? [`${origin}/*`]
    : ["http://*/*", "https://*/*"];
  try {
    return await browser.permissions.request({ origins });
  } catch {
    return false;
  }
}

export async function capturePageContext(options: {
  includeTables: boolean;
}): Promise<PageContext> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) {
    throw new PageAccessError("No active tab was found.", "no_tab");
  }

  const url = tab.url ?? "";
  if (url.startsWith("chrome://") || url.startsWith("edge://") || url.startsWith("about:")) {
    throw new PageAccessError("Chrome does not allow extensions to read this page.", "blocked");
  }

  const origin = siteOrigin(url) ?? undefined;
  const hasBroad = await browser.permissions.contains({
    origins: ["http://*/*", "https://*/*"],
  });
  const hasSite = origin
    ? await browser.permissions.contains({ origins: [`${origin}/*`] })
    : false;

  try {
    const [injection] = await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContext,
      args: [options],
    });
    const result = injection?.result as PageContext | undefined;
    if (!result) {
      throw new PageAccessError("The page did not return any readable content.", "empty");
    }
    return result;
  } catch (error) {
    if (error instanceof PageAccessError) throw error;
    if (!hasBroad && !hasSite) {
      throw new PageAccessError(
        "Elpis needs permission to read this page.",
        "permission",
        origin,
      );
    }
    throw new PageAccessError(
      "Elpis could not read this page. Try the toolbar button, or select text instead.",
      "unknown",
    );
  }
}
