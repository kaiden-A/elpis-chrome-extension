import { useEffect, useRef, useState } from "react";
import type { ActionPayload } from "@a2ui/web_core";
import { browser } from "wxt/browser";

import { AuthScreen } from "@/components/sidepanel/AuthScreen";
import { Brand } from "@/components/sidepanel/Brand";
import { Composer } from "@/components/sidepanel/Composer";
import { MessageBubble } from "@/components/sidepanel/MessageBubble";
import { HistorySheet, SettingsSheet } from "@/components/sidepanel/SettingsSheet";
import { Icon } from "@/components/ui/Icon";
import {
  ApiError,
  exchangeZitadelCode,
  fetchConfig,
  fetchMe,
  startZitadelAuth,
  streamAction,
  streamChat,
} from "@/lib/api";
import type { StreamEvent } from "@/lib/api";
import { clearToken, getToken, setToken } from "@/lib/auth";
import { createProcessor, rendererCapabilities, useA2ui } from "@/lib/a2ui/useA2ui";
import { saveCanvasSurface } from "@/lib/canvas";
import { PENDING_SELECTION_KEY } from "@/lib/constants";
import { capturePageContext, PageAccessError, requestPagePermission } from "@/lib/page-context";
import {
  clearConversations,
  deleteConversation,
  loadConversations,
  loadSettings,
  saveConversation,
  saveSettings,
  titleFor,
} from "@/lib/store";
import type {
  A2uiMessage,
  ChatMessage,
  Conversation,
  Me,
  Mode,
  PageContext,
  PublicConfig,
  Settings,
} from "@/lib/types";

type PendingSelection = {
  text: string;
  url: string;
  title: string;
  at: number;
};

const uid = (prefix: string) => `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;

function extractSurfaceId(message: A2uiMessage): string | undefined {
  const payload =
    message.createSurface ??
    message.updateComponents ??
    message.updateDataModel ??
    message.deleteSurface;
  return typeof payload?.surfaceId === "string" ? payload.surfaceId : undefined;
}

export default function App() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [zitadelBusy, setZitadelBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const conversationsRef = useRef<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const [messages, setMessagesState] = useState<ChatMessage[]>([]);
  const messagesRef = useRef<ChatMessage[]>([]);
  const actionHandlerRef = useRef<(action: ActionPayload) => void>(() => {});
  const makeProcessor = () =>
    createProcessor((action) => actionHandlerRef.current(action));
  const [processor, setProcessor] = useState(() => makeProcessor());
  const { surfaceMap } = useA2ui(processor);

  const [mode, setMode] = useState<Mode>("auto");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageNeedsPermission, setPageNeedsPermission] = useState(false);
  const [pagePermissionOrigin, setPagePermissionOrigin] = useState<string | null>(null);

  const [settings, setSettings] = useState<Settings>({ theme: "system" });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const bottomRef = useRef<HTMLDivElement>(null);

  const setMessages = (next: ChatMessage[] | ((previous: ChatMessage[]) => ChatMessage[])) => {
    const value = typeof next === "function" ? next(messagesRef.current) : next;
    messagesRef.current = value;
    setMessagesState(value);
  };

  const setConversationsSafe = (
    next: Conversation[] | ((previous: Conversation[]) => Conversation[]),
  ) => {
    const value = typeof next === "function" ? next(conversationsRef.current) : next;
    conversationsRef.current = value;
    setConversations(value);
  };

  const showToast = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  };

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end", behavior: streaming ? "auto" : "smooth" });
  }, [messages, surfaceMap.size, streaming]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const cfg = await fetchConfig();
        if (!alive) return;
        setConfig(cfg);
        const [storedToken, storedConversations, storedSettings] = await Promise.all([
          getToken(),
          loadConversations(),
          loadSettings(),
        ]);
        if (!alive) return;
        setConversationsSafe(storedConversations);
        setSettings(storedSettings);

        if (storedToken) {
          try {
            const user = await fetchMe(storedToken);
            if (!alive) return;
            setTokenState(storedToken);
            setMe(user);
            if (storedConversations.length) {
              const first = storedConversations[0];
              if (first) applyConversation(first);
            }
          } catch {
            await clearToken();
          }
        }
      } catch (error) {
        if (alive) {
          setBootError(
            error instanceof Error ? error.message : "Could not reach the Elpis server.",
          );
        }
      } finally {
        if (alive) setBooting(false);
      }
    })();
    return () => {
      alive = false;
    };
    // Boot once. Conversation loading is explicit after this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const session = browser?.storage?.session;
    if (!session) return;
    const loadPending = async () => {
      try {
        const result = await session.get(PENDING_SELECTION_KEY);
        const pending = result[PENDING_SELECTION_KEY] as PendingSelection | undefined;
        if (pending && Date.now() - pending.at < 5 * 60 * 1000) {
          setPageContext({
            url: pending.url,
            title: pending.title,
            selection: pending.text,
            text: "",
            tables: [],
          });
          await session.remove(PENDING_SELECTION_KEY);
        }
      } catch {
        // Selection handoff is best effort.
      }
    };
    void loadPending();
    const listener = (changes: Record<string, { newValue?: unknown }>) => {
      const pending = changes[PENDING_SELECTION_KEY]?.newValue as PendingSelection | undefined;
      if (!pending) return;
      setPageContext({
        url: pending.url,
        title: pending.title,
        selection: pending.text,
        text: "",
        tables: [],
      });
      void session.remove(PENDING_SELECTION_KEY);
    };
    session.onChanged.addListener(listener);
    return () => session.onChanged.removeListener(listener);
  }, []);

  const applyConversation = (conversation: Conversation) => {
    abortRef.current?.abort();
    const nextProcessor = makeProcessor();
    const loadedMessages = conversation.messages.map((message) => ({
      ...message,
      status: message.status === "streaming" ? "stopped" : message.status,
    }));
    for (const message of loadedMessages) {
      for (const surfaceMessage of message.a2ui) {
        try {
          nextProcessor.processMessages(surfaceMessage as never);
        } catch {
          // A stored surface from an older catalog should not block the chat.
        }
      }
    }
    setActiveId(conversation.id);
    activeIdRef.current = conversation.id;
    setMessages(loadedMessages);
    setProcessor(nextProcessor);
    setPageContext(null);
    setPageError(null);
    setPageNeedsPermission(false);
    setPagePermissionOrigin(null);
    setHistoryOpen(false);
  };

  const newChat = () => {
    abortRef.current?.abort();
    setActiveId(null);
    activeIdRef.current = null;
    setMessages([]);
    setProcessor(makeProcessor());
    setPageContext(null);
    setPageError(null);
    setPageNeedsPermission(false);
    setPagePermissionOrigin(null);
    setInput("");
    setHistoryOpen(false);
    window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>(".ec-composer textarea")?.focus();
    }, 30);
  };

  const persist = (nextMessages: ChatMessage[], conversationId: string) => {
    const firstUser = nextMessages.find((message) => message.role === "user");
    const existing = conversationsRef.current.find((item) => item.id === conversationId);
    const now = Date.now();
    const conversation: Conversation = {
      id: conversationId,
      title: existing?.title ?? titleFor(firstUser?.content ?? "New conversation"),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      messages: nextMessages,
    };
    const next = [
      conversation,
      ...conversationsRef.current.filter((item) => item.id !== conversationId),
    ]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 20);
    setConversationsSafe(next);
    setActiveId(conversationId);
    activeIdRef.current = conversationId;
    void saveConversation(conversation);
  };

  const capturePage = async (options?: { includeTables?: boolean }) => {
    setPageLoading(true);
    setPageError(null);
    setPageNeedsPermission(false);
    setPagePermissionOrigin(null);
    try {
      const page = await capturePageContext({ includeTables: options?.includeTables ?? true });
      if (!page.text && !page.selection && page.tables.length === 0) {
        throw new Error("This page has no readable text. Select some text and try again.");
      }
      setPageContext(page);
      return page;
    } catch (error) {
      if (error instanceof PageAccessError && error.code === "permission") {
        setPageNeedsPermission(true);
        setPagePermissionOrigin(error.origin ?? null);
      }
      setPageError(
        error instanceof Error ? error.message : "Elpis could not read this page.",
      );
      return null;
    } finally {
      setPageLoading(false);
    }
  };

  const allowPageSite = async () => {
    if (!pageNeedsPermission) return;
    setPageLoading(true);
    try {
      const granted = await requestPagePermission(pagePermissionOrigin ?? undefined);
      if (!granted) {
        setPageError("Page access was not granted.");
        return;
      }
      setPageNeedsPermission(false);
      setPagePermissionOrigin(null);
      setPageError(null);
      await capturePage();
    } finally {
      setPageLoading(false);
    }
  };

  const runAssistantTurn = async ({
    conversationId,
    processorForTurn,
    userMessage,
    run,
  }: {
    conversationId: string;
    processorForTurn: typeof processor;
    userMessage?: ChatMessage;
    run: (
      signal: AbortSignal,
      onEvent: (event: StreamEvent) => void,
      assistantId: string,
    ) => Promise<void>;
  }) => {
    const previous = messagesRef.current;
    const assistantId = uid("msg");
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      status: "streaming",
      a2ui: [],
      createdAt: Date.now(),
    };

    setMessages(
      userMessage ? [...previous, userMessage, assistantMessage] : [...previous, assistantMessage],
    );
    setActiveId(conversationId);
    activeIdRef.current = conversationId;
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const updateAssistant = (patch: Partial<ChatMessage>) => {
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId ? { ...message, ...patch } : message,
        ),
      );
    };
    const appendText = (delta: string) => {
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? { ...message, content: message.content + delta }
            : message,
        ),
      );
    };
    const handleEvent = (event: StreamEvent) => {
      switch (event.event) {
        case "text":
          appendText(event.data.delta);
          break;
        case "a2ui": {
          const surfaceMessage = event.data as A2uiMessage;
          let surfaceId: string | undefined;
          try {
            processorForTurn.processMessages(surfaceMessage as never);
            surfaceId = extractSurfaceId(surfaceMessage);
          } catch (error) {
            updateAssistant({
              uiError:
                error instanceof Error ? error.message : "Could not draw this interface.",
            });
          }
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    a2ui: [...message.a2ui, surfaceMessage],
                    surfaceId: surfaceId ?? message.surfaceId,
                    surfaceOffset: message.surfaceOffset ?? message.content.length,
                  }
                : message,
            ),
          );
          break;
        }
        case "ui_error":
          updateAssistant({ uiError: event.data.message });
          break;
        case "error":
          updateAssistant({ status: "error", error: event.data.message });
          break;
        case "done":
          updateAssistant({ status: "done" });
          break;
      }
    };

    try {
      await run(controller.signal, handleEvent, assistantId);
    } catch (error) {
      if (controller.signal.aborted) {
        updateAssistant({ status: "stopped" });
      } else if (error instanceof ApiError && error.status === 401) {
        await clearToken();
        setTokenState(null);
        setMe(null);
        setAuthError("Your session expired. Sign in again.");
        updateAssistant({ status: "error", error: "Your session expired." });
      } else {
        updateAssistant({
          status: "error",
          error: error instanceof Error ? error.message : "The answer was interrupted.",
        });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      const finalMessages = messagesRef.current.map((message) => {
        if (message.id !== assistantId || message.status !== "streaming") return message;
        if (!message.content && !message.surfaceId && !message.uiError) {
          return {
            ...message,
            status: "error" as const,
            error: "Elpis returned an empty answer. Please try again.",
          };
        }
        return { ...message, status: "done" as const };
      });
      setMessages(finalMessages);
      persist(finalMessages, conversationId);
    }
  };

  const send = async (
    textOverride?: string,
    options?: { mode?: Mode; page?: PageContext | null },
  ) => {
    const text = (textOverride ?? input).trim();
    if (!token || !text || abortRef.current) return;

    const history = messagesRef.current
      .filter((message) => message.content.trim().length > 0)
      .slice(-12)
      .map((message) => ({ role: message.role, content: message.content }));
    const conversationId = activeIdRef.current ?? uid("conv");
    const userMessage: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: text,
      status: "done",
      a2ui: [],
      createdAt: Date.now(),
    };

    setInput("");
    await runAssistantTurn({
      conversationId,
      processorForTurn: processor,
      userMessage,
      run: (signal, onEvent, assistantId) =>
        streamChat(
          token,
          {
            conversationId,
            messageId: assistantId,
            message: text,
            mode: options?.mode ?? mode,
            history,
            page: options?.page === undefined ? pageContext : options.page,
            rendererCapabilities: rendererCapabilities(processor),
          },
          signal,
          onEvent,
        ),
    });
  };

  const handleA2uiAction = async (action: ActionPayload) => {
    if (!token || abortRef.current) {
      if (abortRef.current) showToast("Wait for Elpis to finish this answer.");
      return;
    }
    const conversationId = activeIdRef.current ?? uid("conv");
    const history = messagesRef.current
      .filter((message) => message.content.trim().length > 0)
      .slice(-12)
      .map((message) => ({ role: message.role, content: message.content }));

    await runAssistantTurn({
      conversationId,
      processorForTurn: processor,
      run: (signal, onEvent) =>
        streamAction(
          token,
          {
            conversationId,
            surfaceId: action.surfaceId,
            action: action as unknown as Record<string, unknown>,
            history,
            page: pageContext,
            rendererCapabilities: rendererCapabilities(processor),
          },
          signal,
          onEvent,
        ),
    });
  };

  actionHandlerRef.current = (action) => {
    void handleA2uiAction(action);
  };

  const quickPrompt = async (kind: "summary" | "quiz" | "analyze" | "plan") => {
    let page = pageContext;
    if (!page || (!page.text && !page.selection && page.tables.length === 0)) {
      page = await capturePage({ includeTables: kind === "analyze" });
      if (!page) return;
    }
    const prompts = {
      summary: { text: "Summarize this page in a few clear points.", mode: "answer" as Mode },
      quiz: { text: "Make a 5-question quiz from this page.", mode: "quiz" as Mode },
      analyze: {
        text: "Analyze the data on this page and chart the key numbers.",
        mode: "analyze" as Mode,
      },
      plan: { text: "Help me plan the next step from this page.", mode: "plan" as Mode },
    };
    const prompt = prompts[kind];
    setMode(prompt.mode);
    await send(prompt.text, { mode: prompt.mode, page });
  };

  const connect = async (value: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const user = await fetchMe(value);
      await setToken(value);
      setTokenState(value);
      setMe(user);
      setBooting(false);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not connect to the server.");
    } finally {
      setAuthBusy(false);
    }
  };

  const signInWithZitadel = async () => {
    setZitadelBusy(true);
    setAuthError(null);
    try {
      const identity = browser?.identity;
      if (!identity?.launchWebAuthFlow) {
        throw new Error("Sign-in requires the installed extension.");
      }
      const redirectUri = identity.getRedirectURL();
      const { authUrl, authId } = await startZitadelAuth(redirectUri);
      const callbackUrl = await identity.launchWebAuthFlow({
        url: authUrl,
        interactive: true,
      });
      if (!callbackUrl) throw new Error("Sign-in was cancelled.");
      const url = new URL(callbackUrl);
      const providerError = url.searchParams.get("error");
      if (providerError) {
        throw new Error(
          url.searchParams.get("error_description") ?? "Sign-in was cancelled.",
        );
      }
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      if (!code || !state) {
        throw new Error("The sign-in provider did not return a code.");
      }
      const session = await exchangeZitadelCode(authId, code, state);
      await setToken(session.token);
      setTokenState(session.token);
      setMe(session.user);
      setBooting(false);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setZitadelBusy(false);
    }
  };

  const signOut = async () => {
    abortRef.current?.abort();
    await clearToken();
    setTokenState(null);
    setMe(null);
    setSettingsOpen(false);
    newChat();
  };

  const clearHistory = async () => {
    await clearConversations();
    setConversationsSafe([]);
    newChat();
    setSettingsOpen(false);
    showToast("Chat history cleared");
  };

  const deleteOne = async (id: string) => {
    await deleteConversation(id);
    const next = conversationsRef.current.filter((item) => item.id !== id);
    setConversationsSafe(next);
    if (activeIdRef.current === id) newChat();
  };

  const openCanvas = async (message: ChatMessage) => {
    if (!message.surfaceId) return;
    const title = message.content.split("\n")[0]?.slice(0, 90) || "Elpis surface";
    const id = await saveCanvasSurface(message.a2ui, message.surfaceId, title);
    await browser.tabs.create({
      url: `${browser.runtime.getURL("/canvas.html")}?id=${encodeURIComponent(id)}`,
    });
  };

  const changeSettings = (next: Settings) => {
    setSettings(next);
    void saveSettings(next);
  };

  if (booting) {
    return (
      <div className="ec-boot">
        <Brand />
        <div className="ec-boot-line" />
        <span>Opening Elpis…</span>
      </div>
    );
  }

  if (!token) {
    return (
      <AuthScreen
        config={config}
        busy={authBusy || zitadelBusy}
        error={authError ?? bootError}
        onConnect={(value) => void connect(value)}
        onZitadel={() => void signInWithZitadel()}
      />
    );
  }

  return (
    <div className="ec-app">
      <header className="ec-header">
        <Brand compact />
        <div className="ec-header-actions">
          <button type="button" className="ec-icon-button" onClick={newChat} aria-label="New chat">
            <Icon name="plus" size={17} />
          </button>
          <button
            type="button"
            className="ec-icon-button"
            onClick={() => setHistoryOpen(true)}
            aria-label="Conversation history"
          >
            <Icon name="history" size={17} />
          </button>
          <button
            type="button"
            className="ec-icon-button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
          >
            <Icon name="settings" size={17} />
          </button>
        </div>
      </header>

      <main className="ec-thread" aria-label="Conversation">
        {messages.length === 0 ? (
          <div className="ec-empty">
            <div className="ec-empty-mark">
              <img src="/elpis.png" alt="" />
            </div>
            <h1>What are we looking at?</h1>
            <p>
              Elpis can read the page with you, turn it into a quiz, or shape the numbers
              into something clearer.
            </p>
            <div className="ec-quick-grid">
              <button type="button" onClick={() => void quickPrompt("summary")}>
                <Icon name="spark" size={17} />
                <span>Summarize this page</span>
              </button>
              <button type="button" onClick={() => void quickPrompt("quiz")}>
                <span className="ec-quick-glyph">Q</span>
                <span>Quiz me</span>
              </button>
              <button type="button" onClick={() => void quickPrompt("analyze")}>
                <span className="ec-quick-glyph">∿</span>
                <span>Chart the data</span>
              </button>
              <button type="button" onClick={() => void quickPrompt("plan")}>
                <span className="ec-quick-glyph">→</span>
                <span>Plan next steps</span>
              </button>
            </div>
            {pageContext ? (
              <div className="ec-empty-page">
                Reading <strong>{pageContext.title || pageContext.url}</strong>
                {pageContext.selection ? " · selection attached" : ""}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="ec-messages">
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                surface={message.surfaceId ? surfaceMap.get(message.surfaceId) : undefined}
                onOpenCanvas={(item) => void openCanvas(item)}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </main>

      <Composer
        value={input}
        onChange={setInput}
        onSend={() => void send()}
        onStop={() => abortRef.current?.abort()}
        streaming={streaming}
        mode={mode}
        onModeChange={setMode}
        page={pageContext}
        onCapturePage={() => void capturePage()}
        onClearPage={() => {
          setPageContext(null);
          setPageError(null);
          setPageNeedsPermission(false);
          setPagePermissionOrigin(null);
        }}
        onAllowPage={pageNeedsPermission ? () => void allowPageSite() : undefined}
        pageLoading={pageLoading}
        pageError={pageError}
      />

      {settingsOpen ? (
        <SettingsSheet
          me={me}
          config={config}
          settings={settings}
          onSettingsChange={changeSettings}
          onClose={() => setSettingsOpen(false)}
          onSignOut={() => void signOut()}
          onClearHistory={() => void clearHistory()}
        />
      ) : null}

      {historyOpen ? (
        <HistorySheet
          conversations={conversations}
          activeId={activeId}
          onSelect={(id) => {
            const conversation = conversationsRef.current.find((item) => item.id === id);
            if (conversation) applyConversation(conversation);
          }}
          onDelete={(id) => void deleteOne(id)}
          onNew={newChat}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}

      {toast ? <div className="ec-toast">{toast}</div> : null}
    </div>
  );
}
