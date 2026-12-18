"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Boxes,
  Code2,
  Download,
  Languages,
  MessageSquare,
  PanelLeft,
  Terminal,
} from "lucide-react";
import Sidebar from "./Sidebar";
import Composer from "./Composer";
import MessageBubble from "./MessageBubble";
import ProviderPicker from "./ProviderPicker";
import ModelPicker from "./ModelPicker";
import TerminalPanel from "./TerminalPanel";
import CodeIDE from "./CodeIDE";
import ProviderManager from "./ProviderManager";
import CatalogBrowser from "./CatalogBrowser";
import SettingsPanel from "./SettingsPanel";
import { DonLogo } from "./Logo";
import { cacheConversations, readCachedConversations, cacheConversationSnapshot, readConversationSnapshot, cacheLocalSettings, readLocalSettings, requestPersistentStorage } from "@/lib/local-store";
import { translate, type Lang } from "@/lib/i18n";
import type {
  CatalogProviderLite,
  ChatMessageView,
  ConversationSummary,
  ModelLite,
  ProviderLite,
  Reaction,
} from "@/lib/client-types";
import type { ActivityItem, AttachmentItem, CitationItem, PlanStep } from "@/lib/types";

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const SUGGESTIONS: Record<Lang, string[]> = {
  ar: [
    "ابحث في الويب عن أحدث نماذج الذكاء الاصطناعي هذا الأسبوع وقارن بينها في جدول",
    "ابنِ صفحة هبوط احترافية (index.html + style.css + app.js) مع معاينة حية",
    "اشرح معمارية Transformer برسم SVG توضيحي داخل الشات",
    "اكتب سكربت Python يحلّل ملف CSV ونفّذه في الطرفية",
  ],
  en: [
    "Search the web for this week's newest AI models and compare them in a table",
    "Build a clean landing page (index.html + style.css + app.js) with live preview",
    "Explain the Transformer architecture with an inline SVG diagram",
    "Write a Python script to analyze a CSV file and run it in the terminal",
  ],
};

type RightPanel = "none" | "terminal" | "ide";

export default function AppShell() {
  const [lang, setLang] = useState<Lang>("ar");
  const [providers, setProviders] = useState<ProviderLite[]>([]);
  const [catalogProviders, setCatalogProviders] = useState<CatalogProviderLite[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationsReady, setConversationsReady] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [providerId, setProviderId] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<ModelLite[]>([]);
  const [thinkingLevel, setThinkingLevel] = useState("medium");
  const [temperature, setTemperature] = useState(0.7);
  const [webSearch, setWebSearch] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const [terminal, setTerminal] = useState(false);
  const [codeMode, setCodeMode] = useState(false);
  const [tokenSaver, setTokenSaver] = useState(true);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanel, setRightPanel] = useState<RightPanel>("none");
  const [ideFile, setIdeFile] = useState<string | null>(null);
  const [ideMode, setIdeMode] = useState<"code" | "split" | "preview">("split");
  const [ideRefresh, setIdeRefresh] = useState(0);
  const [modal, setModal] = useState<"providers" | "catalog" | "settings" | null>(null);
  const [presetToAdd, setPresetToAdd] = useState<string | null>(null);
  const [catalogPick, setCatalogPick] = useState<CatalogProviderLite | null>(null);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const partialRef = useRef<{ id: string; text: string }>({ id: "", text: "" });

  const provider = useMemo(
    () => providers.find((p) => p.id === providerId) ?? null,
    [providers, providerId],
  );

  const notify = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 5000);
  }, []);

  /* ───────────────────────── data loading ───────────────────────── */

  const loadProviders = useCallback(async () => {
    try {
      const res = await fetch("/api/providers", { cache: "no-store" });
      const data = await res.json();
      const list: ProviderLite[] = data.providers ?? [];
      setProviders(list);
      setProviderId((cur) => {
        if (cur && list.some((p) => p.id === cur)) return cur;
        const preferred =
          list.find((p) => p.isDefault) ??
          list.find((p) => (p.liveModels ?? []).length > 0) ??
          list[0];
        return preferred?.id ?? "";
      });
    } catch {
      /* ignore */
    }
  }, []);

  const loadCatalogLite = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog?fast=1&limit=1", { cache: "no-store" });
      const data = await res.json();
      setCatalogProviders(data.providers ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = (data.conversations ?? []) as ConversationSummary[];
      setConversations(list);
      setConversationsReady(true);
      void cacheConversations(list).catch(() => undefined);
    } catch {
      const cached = await readCachedConversations().catch(() => []);
      if (cached.length) setConversations(cached);
      setConversationsReady(true);
    }
  }, []);

  /** Live models from the provider endpoint merged with catalog metadata (pricing, context, capabilities). */
  const loadModels = useCallback(async (id: string, force = false) => {
    if (!id) {
      setModels([]);
      return;
    }
    setRefreshingModels(true);
    try {
      const [liveRes, catalogRes] = await Promise.all([
        fetch(`/api/providers/${encodeURIComponent(id)}/models${force ? "?refresh=1" : ""}`, {
          cache: "no-store",
        }),
        fetch(`/api/catalog?fast=1&modelsFor=${encodeURIComponent(id)}&limit=20000`, {
          cache: "no-store",
        }).catch(() => null),
      ]);
      const live = await liveRes.json();
      const catalogData = catalogRes ? await catalogRes.json().catch(() => null) : null;
      const meta = (live.modelMeta ?? {}) as Record<
        string,
        {
          name?: string;
          context?: number;
          reasoningLevels?: string[];
          vision?: boolean;
          paused?: boolean;
          pausedMessage?: string;
          suggestedAlternative?: string;
        }
      >;
      const catalogModels: ModelLite[] = (catalogData?.models ?? []).map((m: ModelLite) => ({
        ...m,
        providerId: id,
      }));
      const catalogById = new Map(catalogModels.map((m) => [m.id, m]));

      const list: ModelLite[] = (live.models ?? []).map((mid: string) => {
        const m = meta[mid];
        const c = catalogById.get(mid);
        return {
          id: mid,
          name: m?.name ?? c?.name ?? mid,
          providerId: id,
          providerName: "",
          context: m?.context ?? c?.context,
          reasoning: Boolean(m?.reasoningLevels?.length) || Boolean(c?.reasoning),
          reasoningLevels: m?.reasoningLevels ?? c?.reasoningLevels,
          toolCall: c?.toolCall ?? true,
          attachment: m?.vision ?? c?.attachment,
          pricing: c?.pricing ?? "unknown",
          inputCost: c?.inputCost,
          outputCost: c?.outputCost,
          source: c?.source ?? "live",
          paused: Boolean(m?.paused) || Boolean(c?.paused),
          pausedMessage: m?.pausedMessage ?? c?.pausedMessage,
          suggestedAlternative: m?.suggestedAlternative ?? c?.suggestedAlternative,
        };
      });

      // Add catalog-only models not returned by /models (e.g. gateways without a list endpoint)
      for (const c of catalogModels) {
        if (!list.some((m) => m.id === c.id)) list.push({ ...c, providerId: id });
      }

      setModels(list);
      setModel((cur) => {
        if (cur && list.some((m) => m.id === cur)) return cur;
        const preferred = list.find((m) => !m.paused) ?? list[0];
        return preferred?.id ?? "";
      });
    } catch {
      setModels([]);
    } finally {
      setRefreshingModels(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch("/api/auth", { cache: "no-store" });
        const status = await response.json();
        setAuthRequired(Boolean(status.required));
        setAuthenticated(Boolean(status.authenticated));
        setAuthConfigured(Boolean(status.configured));
      } catch {
        setAuthRequired(true);
        setAuthenticated(false);
        setAuthConfigured(false);
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  useEffect(() => {
    void loadProviders();
    void loadConversations();
    void loadCatalogLite();
    void requestPersistentStorage();
    void (async () => {
      const local: Record<string, unknown> = await readLocalSettings().catch(() => ({} as Record<string, unknown>));
      try {
        const response = await fetch("/api/settings", { cache: "no-store" });
        if (!response.ok) throw new Error("settings request failed");
        const payload = await response.json();
        const settings: Record<string, unknown> = { ...local, ...((payload.settings ?? {}) as Record<string, unknown>) };
        if (typeof settings.systemPrompt === "string") setSystemPrompt(settings.systemPrompt);
        if (typeof settings.temperature === "number") setTemperature(settings.temperature);
        if (typeof settings.thinkingLevel === "string") setThinkingLevel(settings.thinkingLevel);
        if (typeof settings.tokenSaver === "boolean") setTokenSaver(settings.tokenSaver);
        void cacheLocalSettings(settings).catch(() => undefined);
      } catch {
        if (typeof local.systemPrompt === "string") setSystemPrompt(local.systemPrompt);
        if (typeof local.temperature === "number") setTemperature(local.temperature);
        if (typeof local.thinkingLevel === "string") setThinkingLevel(local.thinkingLevel);
        if (typeof local.tokenSaver === "boolean") setTokenSaver(local.tokenSaver);
      }
    })();
    try {
      const saved = localStorage.getItem("don-lang");
      if (saved === "ar" || saved === "en") setLang(saved);
      const savedProvider = localStorage.getItem("don-provider");
      const savedModel = localStorage.getItem("don-model");
      if (savedProvider) setProviderId(savedProvider);
      if (savedModel) setModel(savedModel);
    } catch {
      /* ignore */
    }
  }, [loadProviders, loadConversations, loadCatalogLite]);

  useEffect(() => {
    if (providerId) {
      void loadModels(providerId, false);
      try {
        localStorage.setItem("don-provider", providerId);
      } catch {
        /* ignore */
      }
    }
  }, [providerId, loadModels]);

  useEffect(() => {
    if (model) {
      try {
        localStorage.setItem("don-model", model);
      } catch {
        /* ignore */
      }
    }
  }, [model]);

  useEffect(() => {
    if (!conversationsReady) return;
    void cacheConversations(conversations).catch(() => undefined);
  }, [conversations, conversationsReady]);

  useEffect(() => {
    if (!activeId) return;
    const timer = window.setTimeout(() => {
      const conversation = conversations.find((item) => item.id === activeId) ?? null;
      void cacheConversationSnapshot(activeId, { conversation, messages }).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [activeId, messages, conversations]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 320;
    if (nearBottom) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const toggleLang = () => {
    setLang((cur) => {
      const next = cur === "ar" ? "en" : "ar";
      try {
        localStorage.setItem("don-lang", next);
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  /* ───────────────────────── attachments ───────────────────────── */

  const handleAttachFiles = async (files: FileList | File[]) => {
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body: form });
        const data = await res.json();
        if (data.ok && data.attachment) {
          setAttachments((prev) => [...prev, data.attachment as AttachmentItem]);
          setIdeRefresh((k) => k + 1);
        }
      }
    } finally {
      setUploading(false);
    }
  };

  /* ───────────────────────── conversations ───────────────────────── */

  const mapMessages = (rows: unknown[]): ChatMessageView[] =>
    (rows as Record<string, unknown>[]).map((m) => ({
      id: String(m.id),
      role: m.role === "user" ? "user" : "assistant",
      content: String(m.content ?? ""),
      reasoning: String(m.reasoning ?? ""),
      attachments: (m.attachments ?? []) as AttachmentItem[],
      activities: (m.activities ?? []) as ActivityItem[],
      toolCalls: (m.toolCalls ?? []) as ChatMessageView["toolCalls"],
      citations: (m.citations ?? []) as CitationItem[],
      usage: (m.usage ?? {}) as ChatMessageView["usage"],
      plan: (m.plan ?? []) as PlanStep[],
      reactions: (m.reactions ?? []) as Reaction[],
      truncated: Boolean(m.truncated),
      error: typeof m.error === "string" ? m.error : undefined,
      model: String(m.model ?? ""),
      providerId: String(m.providerId ?? ""),
    }));

  const openConversation = async (id: string) => {
    setActiveId(id);
    setRightPanel("none");
    try {
      const res = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const conv = data.conversation as ConversationSummary;
      const mapped = mapMessages(data.messages ?? []);
      setMessages(mapped);
      void cacheConversationSnapshot(id, { conversation: conv ?? null, messages: mapped }).catch(() => undefined);
      if (conv?.providerId) setProviderId(conv.providerId);
      if (conv?.model) setModel(conv.model);
      if (conv?.thinkingLevel) setThinkingLevel(conv.thinkingLevel);
      if (typeof conv?.systemPrompt === "string") setSystemPrompt(conv.systemPrompt);
      setWebSearch(Boolean(conv?.webSearch));
      setDeepResearch(Boolean(conv?.deepResearch));
      setTerminal(Boolean(conv?.terminal));
      setCodeMode(Boolean(conv?.codeMode));
      if (typeof conv?.tokenSaver === "boolean") setTokenSaver(conv.tokenSaver);
      if (typeof conv?.temperature === "number") setTemperature(conv.temperature);
    } catch {
      const cached = await readConversationSnapshot(id).catch(() => null);
      if (cached) {
        setMessages(cached.messages);
        if (cached.conversation?.providerId) setProviderId(cached.conversation.providerId);
        if (cached.conversation?.model) setModel(cached.conversation.model);
        notify(lang === "ar" ? "عرض نسخة المحادثة المحلية المحفوظة؛ التعديلات الجديدة تحتاج اتصالًا بالخادم." : "Showing the locally cached conversation; new server changes require a connection.");
      } else setMessages([]);
    }
  };

  const newChat = () => {
    setActiveId(null);
    setMessages([]);
    setAttachments([]);
    setRightPanel("none");
  };

  const deleteConversation = async (id: string) => {
    await fetch(`/api/conversations/${id}`, { method: "DELETE" });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) newChat();
  };

  const renameConversation = async (id: string, title: string) => {
    await fetch(`/api/conversations/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  };

  /* ───────────────────────── message actions ───────────────────────── */

  const patchMessage = (id: string, patch: Partial<ChatMessageView>) =>
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const editMessage = async (id: string, content: string) => {
    const clean = content.trim();
    if (!activeId || !clean) return;
    const idx = messages.findIndex((m) => m.id === id);
    if (idx < 0) return;
    const trimmed = messages.slice(0, idx + 1).map((m) =>
      m.id === id ? { ...m, content: clean } : m,
    );
    const response = await fetch(`/api/conversations/${activeId}/messages/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: clean, truncateAfter: true }),
    }).catch(() => null);
    if (!response?.ok) {
      notify(lang === "ar" ? "تعذّر حفظ تعديل الرسالة" : "Could not save the message edit");
      return;
    }
    setMessages(trimmed as ChatMessageView[]);
    // Reuse the existing persisted user row; do not create a duplicate.
    await send(clean, undefined, trimmed as ChatMessageView[], undefined, true);
  };

  const reactToMessage = async (id: string, emoji: string) => {
    const target = messages.find((m) => m.id === id);
    const current = target?.reactions ?? [];
    const exists = current.some((r) => r.emoji === emoji && r.by === "user");
    const next = exists
      ? current.filter((r) => !(r.emoji === emoji && r.by === "user"))
      : [...current, { emoji, by: "user" as const, at: Date.now() }];
    patchMessage(id, { reactions: next });
    const response = await fetch(`/api/conversations/${activeId ?? "none"}/messages/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reaction: { emoji } }),
    }).catch(() => null);
    if (!response?.ok) {
      patchMessage(id, { reactions: current });
      notify(lang === "ar" ? "تعذّر حفظ التفاعل على الخادم" : "Could not save reaction to the server");
    } else {
      const payload = await response.json().catch(() => null);
      if (payload?.message?.reactions) patchMessage(id, { reactions: payload.message.reactions as Reaction[] });
    }
  };

  /* ───────────────────────── streaming ───────────────────────── */

  const send = async (
    text: string,
    overrideModel?: string,
    historyOverride?: ChatMessageView[],
    continueFrom?: { partial: string; reason?: string; messageId?: string; previous?: ChatMessageView },
    reuseExistingLastUser = false,
  ) => {
    const content = text.trim();
    const targetModel = overrideModel ?? model;
    if ((!content && attachments.length === 0 && !continueFrom) || streaming) return;
    if (!providerId || !targetModel) {
      setPresetToAdd(null);
      setModal("providers");
      return;
    }

    let conversationId = activeId;
    if (!conversationId) {
      try {
        const res = await fetch("/api/conversations", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: (content || (lang === "ar" ? "محادثة جديدة" : "New chat")).slice(0, 56),
            providerId,
            model: targetModel,
            systemPrompt,
            temperature,
            thinkingLevel,
            webSearch,
            deepResearch,
            terminal,
            codeMode,
            tokenSaver,
          }),
        });
        const data = await res.json();
        conversationId = data.conversation.id as string;
        setActiveId(conversationId);
        setConversations((prev) => [data.conversation, ...prev]);
      } catch {
        return;
      }
    }

    const currentAttachments = continueFrom ? [] : [...attachments];
    const sourceMessages = historyOverride ?? messages;
    const history = sourceMessages
      .filter((m) => !m.pending && (m.content || m.attachments?.length))
      .map((m) => ({ role: m.role, content: m.content, attachments: m.attachments, reactions: m.reactions }));

    // A continuation must keep the exact database/UI row id, not create a
    // second assistant message that the server cannot update.
    const assistantId = continueFrom?.messageId ?? uid();
    partialRef.current = { id: assistantId, text: continueFrom?.partial ?? "" };

    if (!continueFrom && !reuseExistingLastUser) {
      const userMessage: ChatMessageView = {
        id: uid(),
        role: "user",
        content,
        reasoning: "",
        attachments: currentAttachments,
        toolCalls: [],
        citations: [],
        usage: {},
      };
      setMessages((prev) => [...prev, userMessage]);
    }

    const assistantMessage: ChatMessageView = {
      id: assistantId,
      role: "assistant",
      content: continueFrom?.partial ?? "",
      reasoning: continueFrom?.previous?.reasoning ?? "",
      activities: [...(continueFrom?.previous?.activities ?? [])],
      toolCalls: [...(continueFrom?.previous?.toolCalls ?? [])],
      citations: [...(continueFrom?.previous?.citations ?? [])],
      usage: continueFrom?.previous?.usage ?? {},
      plan: [...(continueFrom?.previous?.plan ?? [])],
      reactions: [...(continueFrom?.previous?.reactions ?? [])],
      pending: true,
      startedAt: Date.now(),
      statusLabel: lang === "ar" ? `جارٍ الاتصال بـ ${provider?.name ?? ""}…` : `Connecting to ${provider?.name ?? ""}…`,
      model: targetModel,
      providerId,
      providerName: provider?.name,
      providerLogo: provider?.logo,
      providerDomain: provider?.domain,
    };
    setMessages((prev) => [...prev, assistantMessage]);
    setInput("");
    setAttachments([]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId,
          providerId,
          model: targetModel,
          messages: continueFrom || reuseExistingLastUser
            ? history
            : [...history, { role: "user", content, attachments: currentAttachments }],
          system: systemPrompt,
          temperature,
          thinkingLevel,
          webSearch,
          deepResearch,
          terminal,
          codeMode,
          tokenSaver,
          finishTask: true,
          persistUserMessage: !continueFrom && !reuseExistingLastUser,
          continueFrom: continueFrom ? { partial: continueFrom.partial, reason: continueFrom.reason, messageId: continueFrom.messageId } : undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const payload = await res.json().catch(() => ({}));
        patchMessage(assistantId, {
          pending: false,
          statusLabel: undefined,
          error: payload.error ?? `HTTP ${res.status}`,
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          let evt: Record<string, unknown>;
          try {
            evt = JSON.parse(raw);
          } catch {
            continue;
          }
          const type = evt.type as string;

          if (type === "status") {
            patchMessage(assistantId, { statusLabel: String(evt.label ?? "") });
          } else if (type === "text") {
            const piece = evt.content as string;
            partialRef.current.text += piece;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + piece } : m)),
            );
          } else if (type === "reasoning") {
            const piece = evt.content as string;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, reasoning: m.reasoning + piece } : m)),
            );
          } else if (type === "plan") {
            patchMessage(assistantId, { plan: (evt.steps ?? []) as PlanStep[] });
          } else if (type === "activity") {
            const act = evt.activity as ActivityItem;
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const list = m.activities ?? [];
                const idx = list.findIndex((a) => a.id === act.id);
                const next = idx >= 0 ? list.map((a, i) => (i === idx ? act : a)) : [...list, act];
                return { ...m, activities: next };
              }),
            );
          } else if (type === "tool") {
            const call = {
              id: evt.id as string,
              name: evt.name as string,
              args: (evt.args ?? {}) as Record<string, unknown>,
              status: (evt.status ?? "running") as string,
              result: evt.result as unknown,
              error: evt.error as string | undefined,
              durationMs: evt.durationMs as number | undefined,
              meta: evt.meta as Record<string, unknown> | undefined,
            };
            if (call.status === "done" && call.name === "react_to_message" && call.meta) {
              const reactedMessageId = String(call.meta.messageId ?? "");
              const reactions = Array.isArray(call.meta.reactions) ? call.meta.reactions as Reaction[] : [];
              if (reactedMessageId) patchMessage(reactedMessageId, { reactions });
            }
            if (
              call.status === "done" &&
              ["write_file", "edit_file", "create_folder", "delete_file", "rename_file", "download_file", "run_terminal", "run_code", "export_zip"].includes(call.name)
            ) {
              setIdeRefresh((k) => k + 1);
            }
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const existing = m.toolCalls.find((t) => t.id === call.id);
                const toolCalls = existing
                  ? m.toolCalls.map((t) => (t.id === call.id ? { ...t, ...call } : t))
                  : [...m.toolCalls, call];
                return { ...m, toolCalls };
              }),
            );
          } else if (type === "citations") {
            patchMessage(assistantId, { citations: (evt.items ?? []) as CitationItem[] });
          } else if (type === "error") {
            patchMessage(assistantId, {
              pending: false,
              statusLabel: undefined,
              error: evt.message as string,
              truncated: Boolean(evt.truncated),
              errorPaused: Boolean(evt.paused),
              suggestedAlternative: evt.suggestedAlternative as string | undefined,
            });
          } else if (type === "done") {
            patchMessage(assistantId, {
              pending: false,
              statusLabel: undefined,
              usage: (evt.usage ?? {}) as ChatMessageView["usage"],
              plan: (evt.plan ?? []) as PlanStep[],
              truncated: Boolean(evt.truncated),
            });
            if (evt.title && conversationId) {
              setConversations((prev) =>
                prev.map((c) => (c.id === conversationId ? { ...c, title: String(evt.title) } : c)),
              );
            }
          }
        }
      }
      patchMessage(assistantId, { pending: false, statusLabel: undefined });
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") {
        patchMessage(assistantId, {
          pending: false,
          statusLabel: undefined,
          error: error instanceof Error ? error.message : "Stream error",
        });
      } else {
        patchMessage(assistantId, { pending: false, statusLabel: undefined, truncated: true });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      void loadConversations();
    }
  };

  const regenerate = async () => {
    const lastUserIdx = [...messages].map((m) => m.role).lastIndexOf("user");
    if (lastUserIdx < 0) return;
    const lastUser = messages[lastUserIdx];
    const history = messages.slice(0, lastUserIdx);
    setMessages(history);
    await send(lastUser.content, undefined, history);
  };

  const continueLast = async () => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
    if (!lastAssistant) return;
    const withoutLast = messages.filter((m) => m.id !== lastAssistant.id);
    setMessages(withoutLast);
    await send("", undefined, withoutLast, {
      partial: lastAssistant.content,
      messageId: lastAssistant.id,
      previous: lastAssistant,
      reason: lastAssistant.error ? "خطأ من المزود" : lastAssistant.truncated ? "انقطاع المخرجات" : "توقف مبكر",
    });
  };

  const switchModelAndRetry = async (nextModel: string) => {
    setModel(nextModel);
    const lastUserIdx = [...messages].map((m) => m.role).lastIndexOf("user");
    if (lastUserIdx < 0) return;
    const history = messages.slice(0, lastUserIdx);
    setMessages(history);
    await send(messages[lastUserIdx].content, nextModel, history);
  };

  const openCodeSnippetInIDE = async (codeLang: string, code: string) => {
    const extMap: Record<string, string> = {
      html: "index.html", htm: "index.html", css: "style.css", js: "app.js",
      javascript: "app.js", ts: "app.ts", typescript: "app.ts", svg: "graphic.svg",
      python: "main.py", py: "main.py", json: "data.json", md: "notes.md",
    };
    const fileName = extMap[codeLang.toLowerCase()] ?? `snippet.${codeLang.toLowerCase() || "txt"}`;
    await fetch("/api/files", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "write", path: fileName, content: code }),
    });
    setIdeFile(fileName);
    setIdeMode(/\.(html?|svg)$/i.test(fileName) ? "split" : "code");
    setIdeRefresh((k) => k + 1);
    setRightPanel("ide");
  };

  const exportChat = () => {
    const lines = messages.map(
      (m) => `### ${m.role === "user" ? "You" : "Don AI"} (${m.model ?? ""})\n\n${m.content}`,
    );
    const blob = new Blob([lines.join("\n\n---\n\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `don-ai-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const focusMode = rightPanel !== "none";
  const usageSummary = useMemo(() => {
    const byModel = new Map<string, { prompt: number; completion: number; total: number }>();
    for (const item of messages) {
      if (item.role !== "assistant" || !item.usage) continue;
      const prompt = Number(item.usage.prompt ?? 0);
      const completion = Number(item.usage.completion ?? 0);
      const reportedTotal = Number(item.usage.total ?? 0);
      if (!(prompt || completion || reportedTotal)) continue;
      const key = item.model || (lang === "ar" ? "نموذج غير معروف" : "Unknown model");
      const row = byModel.get(key) ?? { prompt: 0, completion: 0, total: 0 };
      row.prompt += prompt;
      row.completion += completion;
      row.total += reportedTotal || prompt + completion;
      byModel.set(key, row);
    }
    const totals = [...byModel.values()].reduce((acc, row) => ({ prompt: acc.prompt + row.prompt, completion: acc.completion + row.completion, total: acc.total + row.total }), { prompt: 0, completion: 0, total: 0 });
    const details = [...byModel.entries()].map(([name, row]) => `${name}: ${row.total.toLocaleString()} tokens (in ${row.prompt.toLocaleString()} / out ${row.completion.toLocaleString()})`).join("\n");
    return { ...totals, details, models: byModel.size };
  }, [messages, lang]);

  if (!authChecked) {
    return <div className="flex h-dvh items-center justify-center bg-slate-950 text-sm text-slate-300">Don AI</div>;
  }

  if (authRequired && !authenticated) {
    const unlock = async () => {
      setAuthBusy(true);
      setAuthError("");
      try {
        const response = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: authPassword }) });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error ?? `HTTP ${response.status}`);
        window.location.reload();
      } catch (error) {
        setAuthError(error instanceof Error ? error.message : "Authentication failed");
      } finally {
        setAuthBusy(false);
      }
    };
    return (
      <main dir={lang === "ar" ? "rtl" : "ltr"} className="flex min-h-dvh items-center justify-center bg-[#0b0d0c] p-5 text-white">
        <section className="w-full max-w-sm rounded-[28px] border border-white/10 bg-[#141816] p-7 shadow-2xl">
          <div className="mb-6 flex items-center gap-3"><DonLogo size={42}/><div><h1 className="text-xl font-semibold">Don AI</h1><p className="text-xs text-white/50">Private workspace</p></div></div>
          {!authConfigured ? (
            <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-100">{lang === "ar" ? "التطبيق مقفول في بيئة الإنتاج. أضف متغير البيئة DON_APP_PASSWORD في إعدادات الاستضافة قبل فتحه." : "Production access is locked. Set DON_APP_PASSWORD in your hosting environment before signing in."}</p>
          ) : (
            <>
              <label className="mb-2 block text-sm text-white/70">{lang === "ar" ? "كلمة مرور مساحة العمل" : "Workspace password"}</label>
              <input autoFocus type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void unlock(); }} className="w-full rounded-xl border border-white/15 bg-black/25 px-3.5 py-3 text-sm outline-none focus:border-emerald-400" placeholder="••••••••••" />
              {authError && <p className="mt-3 text-sm text-rose-300">{authError}</p>}
              <button type="button" disabled={authBusy || !authPassword} onClick={() => void unlock()} className="mt-4 w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold transition hover:bg-emerald-600 disabled:opacity-50">{authBusy ? (lang === "ar" ? "جارٍ التحقق…" : "Checking…") : (lang === "ar" ? "فتح مساحة العمل" : "Unlock workspace")}</button>
            </>
          )}
        </section>
      </main>
    );
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="flex h-dvh max-h-dvh w-screen overflow-hidden bg-white text-slate-900"
    >
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={(id) => void openConversation(id)}
        onNew={newChat}
        onDelete={(id) => void deleteConversation(id)}
        onRename={(id, title) => void renameConversation(id, title)}
        onOpenProviders={() => {
          setPresetToAdd(null);
          setModal("providers");
        }}
        onOpenCatalog={() => setModal("catalog")}
        onOpenSettings={() => setModal("settings")}
        lang={lang}
        providerCount={catalogProviders.length}
        collapsed={sidebarCollapsed || focusMode}
      />

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-visible bg-white">
        {/* Header */}
        <header className="relative z-40 flex h-[58px] shrink-0 items-center gap-2 overflow-visible border-b border-slate-200 bg-white px-3">
          <a href="/" className="flex shrink-0 items-center gap-2 rounded-xl pe-1.5 transition hover:opacity-80" title="Don AI — By your API key">
            <DonLogo size={32} />
            <span className="hidden leading-tight md:block">
              <span className="block text-[14.5px] font-bold tracking-tight text-slate-950">
                {translate(lang, "appName")}
              </span>
              <span className="block text-[10.5px] font-medium text-slate-400" dir="ltr">
                {translate(lang, "tagline")}
              </span>
            </span>
          </a>

          {!focusMode && (
            <>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                className="shrink-0 rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                title="Sidebar"
              >
                <PanelLeft size={17} />
              </button>
              <div className="hidden h-5 w-px shrink-0 bg-slate-200 sm:block" />
              <div className="flex min-w-0 shrink items-center gap-1.5">
            <ProviderPicker
              providers={providers}
              value={providerId}
              onChange={(nextId) => {
                setProviderId(nextId);
                setModel("");
              }}
              onAddProvider={() => {
                setPresetToAdd(null);
                setModal("providers");
              }}
              lang={lang}
            />
            <ModelPicker
              provider={provider}
              models={models}
              value={model}
              onChange={setModel}
              onRefresh={() => void loadModels(providerId, true)}
              refreshing={refreshingModels}
              lang={lang}
            />
              </div>
            </>
          )}

          {focusMode && (
            <div className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-600">
              {rightPanel === "ide" ? (lang === "ar" ? "مساحة البرمجة" : "Coding workspace") : (lang === "ar" ? "الطرفية" : "Terminal")}
            </div>
          )}

          <div className="ms-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setRightPanel((cur) => (cur === "ide" ? "none" : "ide"))}
              title={translate(lang, "codeIde")}
              className={`rounded-xl p-2 transition ${
                rightPanel === "ide" ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Code2 size={17} />
            </button>
            <button
              type="button"
              onClick={() => setRightPanel((cur) => (cur === "terminal" ? "none" : "terminal"))}
              title={translate(lang, "terminal")}
              className={`rounded-xl p-2 transition ${
                rightPanel === "terminal" ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Terminal size={17} />
            </button>
            <button
              type="button"
              onClick={exportChat}
              title={translate(lang, "exportChat")}
              className="hidden rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:flex"
            >
              <Download size={16} />
            </button>
            <button
              type="button"
              onClick={toggleLang}
              title={translate(lang, "language")}
              className="flex items-center gap-1 rounded-xl px-2 py-1.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Languages size={15} />
              <span>{lang === "ar" ? "EN" : "ع"}</span>
            </button>
          </div>
        </header>

        {/* Body: chat OR focused workspace (never both → no cramped 3-column layout) */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {!focusMode && (
            <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-white">
              <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-5 sm:px-5">
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                  {usageSummary.total > 0 && (
                    <div title={`${lang === "ar" ? "تفصيل استهلاك كل نموذج (الأرقام المبلّغ عنها من المزود فقط)" : "Per-model usage (provider-reported counts only)"}\n${usageSummary.details}`} className="flex items-center gap-2 self-start rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11.5px] text-slate-600">
                      <span className="font-medium">{lang === "ar" ? "استهلاك المحادثة" : "Chat usage"}</span>
                      <span className="font-mono font-semibold text-slate-900">{usageSummary.total.toLocaleString()} tok</span>
                      <span className="text-slate-400">({usageSummary.models} {lang === "ar" ? "نماذج" : "models"})</span>
                    </div>
                  )}
                  {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center pb-6 pt-10 text-center">
                      <DonLogo size={48} />
                      <h1 className="mt-4 text-[26px] font-semibold tracking-tight text-slate-950">
                        {translate(lang, "emptyTitle")}
                      </h1>
                      <p className="mt-1.5 max-w-md text-[14.5px] text-slate-500">
                        {translate(lang, "emptySubtitle")}
                      </p>
                      <div className="mt-7 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                        {SUGGESTIONS[lang].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => void send(s)}
                            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-start text-[13.5px] leading-relaxed text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((m) => (
                    <MessageBubble
                      key={m.id}
                      message={m}
                      lang={lang}
                      provider={provider}
                      onRegenerate={m.role === "assistant" ? () => void regenerate() : undefined}
                      onContinue={m.role === "assistant" ? () => void continueLast() : undefined}
                      onSwitchModel={(alt) => void switchModelAndRetry(alt)}
                      onEdit={m.role === "user" ? (next) => void editMessage(m.id, next) : undefined}
                      onReact={(emoji) => void reactToMessage(m.id, emoji)}
                      onOpenFile={(filePath) => {
                        setIdeFile(filePath);
                        setIdeMode("split");
                        setRightPanel("ide");
                      }}
                      onOpenPreview={(filePath) => {
                        if (filePath) setIdeFile(filePath);
                        setIdeMode("preview");
                        setIdeRefresh((k) => k + 1);
                        setRightPanel("ide");
                      }}
                      onOpenCodeSnippet={(cLang, cBody) => void openCodeSnippetInIDE(cLang, cBody)}
                    />
                  ))}
                </div>
              </div>

              <div className="shrink-0 border-t border-slate-100 bg-white">
                <Composer
                  value={input}
                  onChange={setInput}
                  onSend={() => void send(input)}
                  onStop={() => abortRef.current?.abort()}
                  streaming={streaming}
                  thinkingLevel={thinkingLevel}
                  onThinkingChange={setThinkingLevel}
                  webSearch={webSearch}
                  onWebSearchChange={setWebSearch}
                  deepResearch={deepResearch}
                  onDeepResearchChange={setDeepResearch}
                  terminal={terminal}
                  onTerminalChange={setTerminal}
                  codeMode={codeMode}
                  onCodeModeChange={(v) => {
                    setCodeMode(v);
                    if (v) setRightPanel("ide");
                  }}
                  tokenSaver={tokenSaver}
                  onTokenSaverChange={setTokenSaver}
                  attachments={attachments}
                  onAttachFiles={(files) => void handleAttachFiles(files)}
                  onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
                  uploading={uploading}
                  lang={lang}
                  disabled={!providerId || !model}
                />
              </div>
            </section>
          )}

          {rightPanel === "terminal" && (
            <>
              <TerminalPanel
                lang={lang}
                wide
                onClose={() => setRightPanel("none")}
                onFilesChanged={() => setIdeRefresh((k) => k + 1)}
                onNotify={notify}
              />
              <BackToChat lang={lang} onClick={() => setRightPanel("none")} />
            </>
          )}

          {rightPanel === "ide" && (
            <>
              <CodeIDE
                lang={lang}
                initialFile={ideFile}
                initialMode={ideMode}
                refreshSignal={ideRefresh}
                onClose={() => setRightPanel("none")}
                onNotify={notify}
              />
              <BackToChat lang={lang} onClick={() => setRightPanel("none")} />
            </>
          )}
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-5 start-1/2 z-[60] max-w-[90vw] -translate-x-1/2 truncate rounded-xl bg-slate-900 px-4 py-2 text-[13px] text-white shadow-lg">
          {toast}
        </div>
      )}

      {modal === "providers" && (
        <ProviderManager
          lang={lang}
          providers={providers}
          initialPresetId={presetToAdd}
          initialCatalog={catalogPick}
          onClose={() => {
            setModal(null);
            setPresetToAdd(null);
            setCatalogPick(null);
          }}
          onChanged={() => {
            void loadProviders();
            if (providerId) void loadModels(providerId, false);
          }}
          onUse={(id) => {
            setProviderId(id);
            setModel("");
            setModal(null);
            setPresetToAdd(null);
            setCatalogPick(null);
          }}
        />
      )}

      {modal === "catalog" && (
        <CatalogBrowser
          lang={lang}
          onClose={() => setModal(null)}
          onSelect={(cat) => {
            setCatalogPick(cat);
            setPresetToAdd(cat.id);
            setModal("providers");
          }}
        />
      )}

      {modal === "settings" && (
        <SettingsPanel
          lang={lang}
          values={{ systemPrompt, temperature, thinkingLevel, tokenSaver }}
          onSave={(next) => {
            const settings = { systemPrompt, temperature, thinkingLevel, tokenSaver, ...next };
            if (typeof settings.systemPrompt === "string") setSystemPrompt(settings.systemPrompt);
            if (typeof settings.temperature === "number") setTemperature(settings.temperature);
            if (typeof settings.thinkingLevel === "string") setThinkingLevel(settings.thinkingLevel);
            if (typeof settings.tokenSaver === "boolean") setTokenSaver(settings.tokenSaver);
            void cacheLocalSettings(settings).catch(() => undefined);
            void fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(settings) })
              .then((response) => { if (!response.ok) throw new Error(`HTTP ${response.status}`); })
              .catch(() => notify(lang === "ar" ? "حُفظت الإعدادات محليًا فقط؛ تعذّر مزامنتها مع الخادم." : "Settings saved locally only; server sync failed."));
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

function BackToChat({ lang, onClick }: { lang: Lang; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-5 end-5 z-40 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-[13.5px] font-medium text-white shadow-lg transition hover:bg-slate-700"
    >
      <MessageSquare size={15} />
      {lang === "ar" ? "عودة إلى الشات" : "Back to chat"}
    </button>
  );
}

export { Boxes };
