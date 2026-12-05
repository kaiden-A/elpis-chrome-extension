import type { Me, Mode, PageContext, PublicConfig } from "./types";

export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8787").replace(
  /\/$/,
  "",
);

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown; error?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (typeof body.error === "string") return body.error;
  } catch {
    // Fall through to a generic message.
  }
  return `Request failed (${response.status}).`;
}

async function request<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Elpis-Client": "extension",
    },
  });
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  return (await response.json()) as T;
}

export async function fetchConfig(): Promise<PublicConfig> {
  const response = await fetch(`${API_BASE}/v1/config`, {
    headers: { "X-Elpis-Client": "extension" },
  });
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  return (await response.json()) as PublicConfig;
}

export function fetchMe(token: string): Promise<Me> {
  return request<Me>("/v1/me", token);
}

export type AuthStart = {
  authUrl: string;
  authId: string;
};

export type AuthSession = {
  token: string;
  user: Me;
};

export async function startZitadelAuth(redirectUri: string): Promise<AuthStart> {
  const response = await fetch(`${API_BASE}/v1/auth/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Elpis-Client": "extension",
    },
    body: JSON.stringify({ redirectUri }),
  });
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  return (await response.json()) as AuthStart;
}

export async function exchangeZitadelCode(
  authId: string,
  code: string,
  state: string,
): Promise<AuthSession> {
  const response = await fetch(`${API_BASE}/v1/auth/exchange`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Elpis-Client": "extension",
    },
    body: JSON.stringify({ authId, code, state }),
  });
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  return (await response.json()) as AuthSession;
}

export type StreamEvent =
  | { event: "meta"; data: { conversationId: string; messageId: string; mode: string; catalogId: string } }
  | { event: "text"; data: { delta: string } }
  | { event: "a2ui"; data: Record<string, unknown> }
  | { event: "ui_error"; data: { code: string; message: string; retryable?: boolean } }
  | { event: "done"; data: { elapsedMs: number; usage: unknown } }
  | { event: "error"; data: { code: string; message: string; retryable?: boolean } };

type StreamBody = {
  conversationId: string;
  messageId: string;
  message: string;
  mode: Mode;
  history: { role: "user" | "assistant"; content: string }[];
  page: PageContext | null;
  rendererCapabilities: unknown;
};

type ActionBody = {
  conversationId: string;
  surfaceId: string;
  action: Record<string, unknown>;
  history: { role: "user" | "assistant"; content: string }[];
  page: PageContext | null;
  rendererCapabilities: unknown;
};

function parseBlock(block: string): { event: string; data: string } | null {
  let event = "message";
  const data: string[] = [];
  for (const rawLine of block.split("\n")) {
    const line = rawLine.trimEnd();
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      data.push(line.slice(5).trimStart());
    }
  }
  if (!data.length) return null;
  return { event, data: data.join("\n") };
}

export async function streamChat(
  token: string,
  body: StreamBody,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Elpis-Client": "extension",
    },
    body: JSON.stringify(body),
    signal,
  });
  await readEventStream(response, onEvent);
}

export async function streamAction(
  token: string,
  body: ActionBody,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/actions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Elpis-Client": "extension",
    },
    body: JSON.stringify(body),
    signal,
  });
  await readEventStream(response, onEvent);
}

async function readEventStream(
  response: Response,
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  if (!response.body) {
    throw new ApiError("The server did not return a stream.", 502);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replaceAll("\r\n", "\n");
    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const parsed = parseBlock(block);
      if (parsed) {
        let data: unknown;
        try {
          data = JSON.parse(parsed.data) as unknown;
        } catch {
          // Ignore malformed events; the next one may still be valid.
          boundary = buffer.indexOf("\n\n");
          continue;
        }
        onEvent({ event: parsed.event, data } as StreamEvent);
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
