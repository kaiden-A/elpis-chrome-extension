export type ChatRole = "user" | "assistant";
export type ChatStatus = "streaming" | "done" | "error" | "stopped";
export type Mode = "auto" | "answer" | "quiz" | "analyze" | "plan";

export type A2uiMessage = Record<string, unknown> & {
  version?: string;
  createSurface?: { surfaceId?: string };
  updateComponents?: { surfaceId?: string };
  updateDataModel?: { surfaceId?: string };
  deleteSurface?: { surfaceId?: string };
};

export type PageTable = {
  caption: string;
  rows: (string | number)[][];
};

export type PageContext = {
  url: string;
  title: string;
  selection: string;
  text: string;
  tables: PageTable[];
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  status: ChatStatus;
  a2ui: A2uiMessage[];
  surfaceId?: string;
  surfaceOffset?: number;
  uiError?: string;
  error?: string;
  createdAt: number;
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
};

export type PublicConfig = {
  authMode: "token" | "zitadel";
  catalogId: string;
  appVersion: string;
  limits: {
    maxMessageChars: number;
    maxHistoryMessages: number;
    maxPageChars: number;
    requestsPerMinute: number;
    maxConcurrentStreams: number;
  };
  zitadel: { issuer: string; clientId: string; redirectUri?: string } | null;
};

export type Me = {
  id: string;
  kind: "local" | "user";
  email: string | null;
  name: string | null;
};

export type Settings = {
  theme: "system" | "light" | "dark";
};
