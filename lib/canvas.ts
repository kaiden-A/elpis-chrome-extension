import { browser } from "wxt/browser";

import type { A2uiMessage } from "./types";

const KEY = "elpis:canvas";
const MAX_ENTRIES = 10;

export type CanvasEntry = {
  id: string;
  title: string;
  surfaceId: string;
  messages: A2uiMessage[];
  createdAt: number;
};

async function readAll(): Promise<CanvasEntry[]> {
  try {
    const result = await browser.storage.local.get(KEY);
    const value = result[KEY];
    return Array.isArray(value) ? (value as CanvasEntry[]) : [];
  } catch {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as CanvasEntry[]) : [];
    } catch {
      return [];
    }
  }
}

async function writeAll(entries: CanvasEntry[]): Promise<void> {
  try {
    await browser.storage.local.set({ [KEY]: entries });
  } catch {
    localStorage.setItem(KEY, JSON.stringify(entries));
  }
}

export async function saveCanvasSurface(
  messages: A2uiMessage[],
  surfaceId: string,
  title: string,
): Promise<string> {
  const id = `canvas_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const entry: CanvasEntry = {
    id,
    title,
    surfaceId,
    messages,
    createdAt: Date.now(),
  };
  const entries = [entry, ...(await readAll()).filter((item) => item.id !== id)].slice(
    0,
    MAX_ENTRIES,
  );
  await writeAll(entries);
  return id;
}

export async function loadCanvasSurface(id: string): Promise<CanvasEntry | null> {
  const entries = await readAll();
  return entries.find((entry) => entry.id === id) ?? null;
}
