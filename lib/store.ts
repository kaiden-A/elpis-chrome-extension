import { browser } from "wxt/browser";

import type { Conversation, Settings } from "./types";

const CONVERSATIONS_KEY = "elpis:conversations";
const SETTINGS_KEY = "elpis:settings";
const MAX_CONVERSATIONS = 20;

const DEFAULT_SETTINGS: Settings = { theme: "system" };

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const result = await browser.storage.local.get(key);
    const value = result[key];
    if (value === undefined) return fallback;
    return value as T;
  } catch {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  try {
    await browser.storage.local.set({ [key]: value });
  } catch {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

export async function loadConversations(): Promise<Conversation[]> {
  const conversations = await readJson<Conversation[]>(CONVERSATIONS_KEY, []);
  return [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveConversation(conversation: Conversation): Promise<void> {
  const conversations = await loadConversations();
  const next = [
    conversation,
    ...conversations.filter((item) => item.id !== conversation.id),
  ]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CONVERSATIONS);
  await writeJson(CONVERSATIONS_KEY, next);
}

export async function deleteConversation(id: string): Promise<void> {
  const conversations = await loadConversations();
  await writeJson(
    CONVERSATIONS_KEY,
    conversations.filter((item) => item.id !== id),
  );
}

export async function clearConversations(): Promise<void> {
  await writeJson(CONVERSATIONS_KEY, []);
}

export async function loadSettings(): Promise<Settings> {
  return readJson<Settings>(SETTINGS_KEY, DEFAULT_SETTINGS);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await writeJson(SETTINGS_KEY, settings);
}

export function titleFor(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New conversation";
  return clean.length > 48 ? `${clean.slice(0, 47)}…` : clean;
}
