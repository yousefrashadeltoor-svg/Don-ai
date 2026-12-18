"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Smile,
  Terminal,
  Wrench,
} from "lucide-react";
import Markdown from "./Markdown";
import Logo from "./Logo";
import FileIcon from "./FileIcon";
import SourcesStack from "./SourcesStack";
import { translate, type Lang } from "@/lib/i18n";
import type { ChatMessageView, ProviderLite } from "@/lib/client-types";
import type { PlanStep } from "@/lib/types";

interface MessageBubbleProps {
  message: ChatMessageView;
  lang: Lang;
  provider?: ProviderLite | null;
  onRegenerate?: () => void;
  onContinue?: () => void;
  onSwitchModel?: (modelId: string) => void;
  onOpenFile?: (path: string) => void;
  onOpenCodeSnippet?: (lang: string, code: string) => void;
  onOpenPreview?: (path?: string) => void;
  onEdit?: (content: string) => void;
  onReact?: (emoji: string) => void;
}

const REACTIONS = ["👍", "👎", "❤️", "🎉", "🤔", "👀"];

function Elapsed({ startedAt }: { startedAt: number }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec((Date.now() - startedAt) / 1000), 200);
    return () => clearInterval(id);
  }, [startedAt]);
  return <span className="font-mono text-[11.5px] text-slate-400">{sec.toFixed(1)}s</span>;
}

function ToolIcon({ name }: { name: string }) {
  if (name === "run_terminal" || name === "run_code") return <Terminal size={13} />;
  if (["web_search", "deep_research", "fetch_url"].includes(name)) return <ExternalLink size={13} />;
  if (["download_file", "publish_file", "export_zip"].includes(name)) return <Download size={13} />;
  if (name === "update_plan") return <CheckCircle2 size={13} />;
  return <FileCode2 size={13} />;
}

/** Live plan checklist with progressive ✓ marks. */
function PlanList({ steps, lang }: { steps: PlanStep[]; lang: Lang }) {
  if (!steps.length) return null;
  const done = steps.filter((s) => s.status === "done").length;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2">
        <CheckCircle2 size={14} className="text-slate-600" />
        <span className="text-[13px] font-semibold text-slate-800">
          {lang === "ar" ? "خطة العمل" : "Task plan"}
        </span>
        <span className="ms-auto font-mono text-[11.5px] text-slate-500">
          {done}/{steps.length}
        </span>
        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
          <span
            className="block h-full rounded-full bg-slate-900 transition-all duration-500"
            style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }}
          />
        </span>
      </div>
      <ul className="divide-y divide-slate-100">
        {steps.map((s) => (
          <li key={s.id} className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px]">
            {s.status === "done" ? (
              <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
            ) : s.status === "active" ? (
              <Loader2 size={15} className="shrink-0 animate-spin text-slate-500" />
            ) : s.status === "error" ? (
              <AlertCircle size={15} className="shrink-0 text-rose-500" />
            ) : (
              <Circle size={15} className="shrink-0 text-slate-300" />
            )}
            <span className={s.status === "done" ? "text-slate-500 line-through" : "text-slate-800"}>
              {s.title}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function MessageBubble({
  message,
  lang,
  provider,
  onRegenerate,
  onContinue,
  onSwitchModel,
  onOpenFile,
  onOpenCodeSnippet,
  onOpenPreview,
  onEdit,
  onReact,
}: MessageBubbleProps) {
  const [showReasoning, setShowReasoning] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [openTool, setOpenTool] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [showReactions, setShowReactions] = useState(false);
  const isUser = message.role === "user";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  if (isUser) {
    return (
      <div className="group flex w-full justify-end animate-fade-in">
        <div className="max-w-[min(80%,720px)] space-y-1.5">
          {message.attachments?.length ? (
            <div className="flex flex-wrap justify-end gap-2">
              {message.attachments.map((att) =>
                att.kind === "image" && (att.dataUrl || att.url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={att.id}
                    src={att.dataUrl ?? att.url}
                    alt={att.name}
                    className="max-h-44 rounded-2xl border border-slate-200 object-cover"
                  />
                ) : (
                  <span
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12.5px] text-slate-700"
                  >
                    <FileIcon name={att.name} size={14} />
                    {att.name}
                  </span>
                ),
              )}
            </div>
          ) : null}

          {editing ? (
            <div className="rounded-[20px] border border-slate-300 bg-white p-2">
              <textarea
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={Math.min(10, Math.max(3, draft.split("\n").length))}
                className="w-full resize-none bg-transparent px-2 py-1 text-[15px] leading-7 text-slate-900 outline-none"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraft(message.content);
                  }}
                  className="rounded-lg px-3 py-1.5 text-[13px] text-slate-600 hover:bg-slate-100"
                >
                  {translate(lang, "cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    onEdit?.(draft);
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-slate-700"
                >
                  {translate(lang, "save")}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[20px] bg-slate-100 px-4 py-2.5 text-[15px] leading-[1.75] text-slate-900">
              <p className="whitespace-pre-wrap">{message.content}</p>
            </div>
          )}

          <div className="flex items-center justify-end gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
            {message.reactions?.map((r, i) => (
              <span key={`${r.by}-${r.emoji}-${i}`} title={r.by === "assistant" ? (lang === "ar" ? "تفاعل النموذج" : "Assistant reaction") : (lang === "ar" ? "تفاعلك" : "Your reaction")} className={`rounded-full px-1.5 text-[12px] ${r.by === "assistant" ? "bg-emerald-50" : "bg-slate-100"}`}>
                {r.emoji}
              </span>
            ))}
            {onReact && (
              <div className="relative">
                <button type="button" onClick={() => setShowReactions((v) => !v)} title={lang === "ar" ? "إضافة تفاعل" : "Add reaction"} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
                  <Smile size={13} />
                </button>
                {showReactions && (
                  <div className="absolute bottom-full end-0 z-30 mb-1 flex gap-0.5 rounded-full border border-slate-200 bg-white p-1 shadow-lg">
                    {REACTIONS.map((emoji) => {
                      const mine = message.reactions?.some((r) => r.emoji === emoji && r.by === "user");
                      return <button key={emoji} type="button" onClick={() => { onReact(emoji); setShowReactions(false); }} className={`rounded-full px-1.5 py-0.5 text-[15px] transition hover:bg-slate-100 ${mine ? "bg-slate-200" : ""}`}>{emoji}</button>;
                    })}
                  </div>
                )}
              </div>
            )}
            {!editing && onEdit && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                title={translate(lang, "edit")}
              >
                <Pencil size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const fileEdits = (message.toolCalls ?? []).filter(
    (c) =>
      ["write_file", "edit_file", "download_file", "rename_file"].includes(c.name) &&
      typeof c.meta?.path === "string",
  );

  return (
    <div className="group flex w-full gap-3 animate-fade-in">
      <div className="mt-1 shrink-0">
        <Logo
          name={message.providerName ?? provider?.name ?? "AI"}
          modelId={message.model}
          icon={message.providerLogo ?? provider?.logo}
          domain={message.providerDomain ?? provider?.domain}
          size={30}
          rounded="rounded-full"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {/* Live status while the model works (never a silent gap) */}
        {message.pending && (
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] text-slate-600">
            <Loader2 size={13} className="animate-spin text-slate-500" />
            <span>{message.statusLabel ?? (lang === "ar" ? "جارٍ العمل…" : "Working…")}</span>
            {message.startedAt ? <Elapsed startedAt={message.startedAt} /> : null}
          </div>
        )}

        {/* Plan checklist */}
        {message.plan && message.plan.length > 0 && <PlanList steps={message.plan} lang={lang} />}

        {/* Sources: overlapping official platform logos */}
        {message.citations && message.citations.length > 0 && (
          <SourcesStack citations={message.citations} lang={lang} />
        )}

        {/* Reasoning trace */}
        {message.reasoning && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowReasoning((v) => !v)}
              className="flex w-full items-center gap-2 px-3.5 py-2 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100/70"
            >
              <Brain size={14} className="text-slate-500" />
              <span>{lang === "ar" ? "مسار التفكير" : "Reasoning"}</span>
              <ChevronDown size={13} className={`ms-auto transition ${showReasoning ? "rotate-180" : ""}`} />
            </button>
            {showReasoning && (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap border-t border-slate-200 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-slate-600">
                {message.reasoning}
              </pre>
            )}
          </div>
        )}

        {/* File change chips (small, scrollable) */}
        {fileEdits.length > 0 && (
          <div className="flex max-h-[132px] flex-wrap gap-1.5 overflow-y-auto">
            {fileEdits.map((edit) => {
              const p = String(edit.meta?.path ?? "");
              const added = Number(edit.meta?.added ?? 0);
              const removed = Number(edit.meta?.removed ?? 0);
              return (
                <div
                  key={edit.id}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[12.5px] shadow-2xs"
                >
                  <FileIcon name={p} size={14} />
                  <span className="max-w-[190px] truncate font-mono text-slate-900">{p}</span>
                  {added > 0 && <span className="font-mono text-[11px] text-emerald-700">+{added}</span>}
                  {removed > 0 && <span className="font-mono text-[11px] text-rose-600">-{removed}</span>}
                  {edit.name === "download_file" && edit.meta?.size != null && (
                    <span className="font-mono text-[11px] text-slate-400">
                      {(Number(edit.meta.size) / 1024).toFixed(0)}KB
                    </span>
                  )}
                  {onOpenFile && (
                    <button
                      type="button"
                      onClick={() => onOpenFile(p)}
                      className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                    >
                      {translate(lang, "openInEditor")}
                    </button>
                  )}
                  {onOpenPreview && /\.(html?|svg)$/i.test(p) && (
                    <button
                      type="button"
                      onClick={() => onOpenPreview(p)}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-slate-700"
                    >
                      <ExternalLink size={10} />
                      {translate(lang, "preview")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Tool steps (collapsed by default = clean chat) */}
        {(message.toolCalls?.length > 0 || (message.activities?.length ?? 0) > 0) && (
          <div>
            <button
              type="button"
              onClick={() => setShowSteps((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <Wrench size={12} />
              <span>
                {lang === "ar"
                  ? `${message.toolCalls?.length || 0} خطوة`
                  : `${message.toolCalls?.length || 0} steps`}
              </span>
              <ChevronDown size={12} className={`transition ${showSteps ? "rotate-180" : ""}`} />
            </button>
            {showSteps && (
              <div className="mt-1 max-h-[320px] space-y-1.5 overflow-y-auto pe-1">
                {message.toolCalls.map((call) => (
                  <div key={call.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
                    <button
                      type="button"
                      onClick={() => setOpenTool((cur) => (cur === call.id ? null : call.id))}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-[12.5px] text-slate-700 hover:bg-slate-100"
                    >
                      <ToolIcon name={call.name} />
                      <span className="font-mono font-medium">{call.name}</span>
                      <span className="truncate text-[11.5px] text-slate-400">
                        {String((call.args as Record<string, unknown>)?.command ?? (call.args as Record<string, unknown>)?.query ?? (call.args as Record<string, unknown>)?.path ?? "")}
                      </span>
                      {call.durationMs != null && (
                        <span className="ms-auto shrink-0 text-[11px] text-slate-400">{call.durationMs}ms</span>
                      )}
                      {call.status === "running" && <Loader2 size={12} className="animate-spin text-slate-400" />}
                      {call.status === "done" && <Check size={12} className="text-emerald-600" />}
                      {call.status === "error" && <AlertCircle size={12} className="text-rose-500" />}
                    </button>
                    {openTool === call.id && (
                      <div className="border-t border-slate-200 bg-white px-3 py-2" dir="ltr">
                        <pre className="mb-1.5 max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 font-mono text-[11.5px] text-slate-600">
                          {JSON.stringify(call.args ?? {}, null, 2)}
                        </pre>
                        {call.result ? (
                          <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2.5 font-mono text-[11.5px] leading-relaxed text-slate-100">
                            {String(call.result)}
                          </pre>
                        ) : null}
                        {call.error && <p className="text-[12px] text-rose-600">{call.error}</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Error banner with one-click model switch */}
        {message.error && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-[14px] text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertCircle size={17} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="leading-relaxed">{message.error}</p>
                <div className="flex flex-wrap gap-2">
                  {message.suggestedAlternative && onSwitchModel && (
                    <button
                      type="button"
                      onClick={() => onSwitchModel(message.suggestedAlternative as string)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-slate-700"
                    >
                      <ArrowLeftRight size={13} />
                      {translate(lang, "switchTo")} {message.suggestedAlternative}
                    </button>
                  )}
                  {onContinue && (
                    <button
                      type="button"
                      onClick={onContinue}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <RefreshCw size={13} />
                      {lang === "ar" ? "إعادة المحاولة" : "Retry"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Answer body: markdown + inline SVG/HTML/math/media */}
        {message.content ? (
          <Markdown content={message.content} onOpenInIDE={onOpenCodeSnippet} />
        ) : null}

        {/* Truncated / stopped early → continue exactly from where it stopped */}
        {(message.truncated || (message.pending === false && onContinue && !message.content)) &&
          message.content && (
            <button
              type="button"
              onClick={onContinue}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-800 hover:bg-slate-50"
            >
              <PlayCircle size={14} />
              {lang === "ar" ? "استكمال من نقطة التوقف" : "Continue from where it stopped"}
            </button>
          )}

        {/* Footer: copy / retry / continue / react / tokens */}
        {!message.pending && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[12px] text-slate-400">
            {message.content && (
              <button
                type="button"
                onClick={copy}
                className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-slate-100 hover:text-slate-700"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? translate(lang, "copied") : translate(lang, "copy")}
              </button>
            )}
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-slate-100 hover:text-slate-700"
              >
                <RefreshCw size={12} />
                {translate(lang, "regenerate")}
              </button>
            )}
            {onContinue && message.content && (
              <button
                type="button"
                onClick={onContinue}
                className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-slate-100 hover:text-slate-700"
              >
                <Plus size={12} />
                {lang === "ar" ? "استكمال" : "Continue"}
              </button>
            )}
            {onReact && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowReactions((v) => !v)}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-slate-100 hover:text-slate-700"
                >
                  <Smile size={12} />
                </button>
                {showReactions && (
                  <div className="absolute bottom-full start-0 z-20 mb-1 flex gap-0.5 rounded-full border border-slate-200 bg-white p-1 shadow-lg">
                    {REACTIONS.map((emoji) => {
                      const mine = message.reactions?.some((r) => r.emoji === emoji && r.by === "user");
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            onReact(emoji);
                            setShowReactions(false);
                          }}
                          className={`rounded-full px-1.5 py-0.5 text-[15px] transition hover:bg-slate-100 ${
                            mine ? "bg-slate-200" : ""
                          }`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {message.reactions && message.reactions.length > 0 && (
              <span className="flex items-center gap-0.5">
                {message.reactions.map((r, i) => (
                  <span key={i} className="rounded-full bg-slate-100 px-1.5 text-[12px]">
                    {r.emoji}
                  </span>
                ))}
              </span>
            )}
            {message.usage?.saved ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">
                −{message.usage.saved.toLocaleString()} tok
              </span>
            ) : null}
            {message.model && <span className="ms-auto font-mono text-[11px]">{message.model}</span>}
            {message.usage?.total ? (
              <span className="font-mono text-[11px]">{message.usage.total.toLocaleString()} tok</span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
