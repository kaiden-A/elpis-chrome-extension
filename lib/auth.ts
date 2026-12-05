import { browser } from "wxt/browser";

const TOKEN_KEY = "elpis:token";

export async function getToken(): Promise<string | null> {
  try {
    const result = await browser.storage.local.get(TOKEN_KEY);
    const value = result[TOKEN_KEY];
    return typeof value === "string" && value ? value : null;
  } catch {
    return localStorage.getItem(TOKEN_KEY);
  }
}

export async function setToken(token: string): Promise<void> {
  try {
    await browser.storage.local.set({ [TOKEN_KEY]: token });
  } catch {
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export async function clearToken(): Promise<void> {
  try {
    await browser.storage.local.remove(TOKEN_KEY);
  } catch {
    localStorage.removeItem(TOKEN_KEY);
  }
}
