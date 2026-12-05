import { browser } from "wxt/browser";

import { extractPageContext } from "./page-extract";
import type { PageContext } from "./types";

export class PageAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PageAccessError";
  }
}

export async function capturePageContext(options: {
  includeTables: boolean;
}): Promise<PageContext> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) throw new PageAccessError("No active tab was found.");
  const url = tab.url ?? "";
  if (url.startsWith("chrome://") || url.startsWith("edge://") || url.startsWith("about:")) {
    throw new PageAccessError("Chrome does not allow extensions to read this page.");
  }

  try {
    const [injection] = await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContext,
      args: [options],
    });
    const result = injection?.result as PageContext | undefined;
    if (!result) throw new PageAccessError("The page did not return any readable content.");
    return result;
  } catch (error) {
    if (error instanceof PageAccessError) throw error;
    throw new PageAccessError(
      "Elpis could not read this page. Click the Elpis toolbar button on the page, then try again.",
    );
  }
}
