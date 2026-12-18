"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Brain,
  Code2,
  FileText,
  Globe,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  Telescope,
  X,
  Zap,
} from "lucide-react";
import { LEVEL_LABELS, translate, type Lang } from "@/lib/i18n";
import type { AttachmentItem } from "@/lib/types";

interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  thinkingLevel: string;
  onThinkingChange: (v: string) => void;
  webSearch: boolean;
  onWebSearchChange: (v: boolean) => void;
  deepResearch: boolean;
  onDeepResearchChange: (v: boolean) => void;
  terminal: boolean;
  onTerminalChange: (v: boolean) => void;
  codeMode: boolean;
  onCodeModeChange: (v: boolean) => void;
  tokenSaver: boolean;
  onTokenSaverChange: (v: boolean) => void;
  attachments: AttachmentItem[];
  onAttachFiles: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  uploading?: boolean;
  lang: Lang;
  disabled?: boolean;
}

const LEVELS = ["none", "low", "medium", "high", "max"] as const;

export default function Composer({
  value,
  onChange,
  onSend,
  onStop,
  streaming,
  thinkingLevel,
  onThinkingChange,
  webSearch,
  onWebSearchChange,
  deepResearch,
  onDeepResearchChange,
  terminal,
  onTerminalChange,
  codeMode,
  onCodeModeChange,
  tokenSaver,
  onTokenSaverChange,
  attachments,
  onAttachFiles,
  onRemoveAttachment,
  uploading,
  lang,
  disabled,
}: ComposerProps) {
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const skillsRef = useRef<HTMLDivElement | null>(null);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (skillsRef.current && !skillsRef.current.contains(e.target as Node)) {
        setSkillsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const activeSkillsCount = [webSearch, deepResearch, terminal, codeMode].filter(Boolean).length;

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!streaming && !disabled && (value.trim() || attachments.length)) onSend();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      onAttachFiles(files);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-4 pt-1 sm:px-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) onAttachFiles(e.dataTransfer.files);
        }}
        className={`relative rounded-[26px] border bg-white p-2.5 shadow-[0_6px_30px_-14px_rgba(15,23,42,0.12)] transition ${
          dragging
            ? "border-slate-900 bg-slate-50"
            : "border-slate-200 focus-within:border-slate-300"
        }`}
      >
        {/* Attached files & image previews */}
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-2 pt-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="group relative flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12.5px] text-slate-700"
              >
                {att.kind === "image" && (att.dataUrl || att.url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={att.dataUrl ?? att.url}
                    alt={att.name}
                    className="h-8 w-8 rounded-lg object-cover"
                  />
                ) : (
                  <FileText size={16} className="shrink-0 text-slate-500" />
                )}
                <span className="max-w-[140px] truncate font-medium">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          ref={textRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKey}
          onPaste={handlePaste}
          rows={1}
          disabled={disabled}
          placeholder={translate(lang, "placeholder")}
          className="max-h-[220px] w-full resize-none bg-transparent px-3 py-2 text-[15.5px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
        />

        <div className="flex items-center gap-2 px-1 pt-1">
          {/* Attachment button */}
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onAttachFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            title={translate(lang, "attachFile")}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <Paperclip size={16} />
          </button>

          {/* Compact Skills popover trigger */}
          <div className="relative" ref={skillsRef}>
            <button
              type="button"
              onClick={() => setSkillsOpen((v) => !v)}
              className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-medium transition ${
                activeSkillsCount > 0 || skillsOpen
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <SlidersHorizontal size={14} />
              <span>{translate(lang, "skills")}</span>
              {activeSkillsCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1 text-[11px]">
                  {activeSkillsCount}
                </span>
              )}
            </button>

            {skillsOpen && (
              <div className="absolute bottom-[calc(100%+10px)] start-0 z-50 w-[min(300px,calc(100vw-32px))] rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl shadow-slate-900/12 animate-fade-in">
                <div className="space-y-1">
                  <SkillToggle
                    icon={<Globe size={16} />}
                    label={translate(lang, "webSearch")}
                    active={webSearch}
                    onClick={() => onWebSearchChange(!webSearch)}
                  />
                  <SkillToggle
                    icon={<Telescope size={16} />}
                    label={translate(lang, "deepResearch")}
                    active={deepResearch}
                    onClick={() => {
                      const next = !deepResearch;
                      onDeepResearchChange(next);
                      if (next) onWebSearchChange(true);
                    }}
                  />
                  <SkillToggle
                    icon={<Terminal size={16} />}
                    label={translate(lang, "terminal")}
                    active={terminal}
                    onClick={() => onTerminalChange(!terminal)}
                  />
                  <SkillToggle
                    icon={<Code2 size={16} />}
                    label={translate(lang, "codeIde")}
                    active={codeMode}
                    onClick={() => onCodeModeChange(!codeMode)}
                  />
                  <SkillToggle
                    icon={<Zap size={16} />}
                    label={translate(lang, "tokenSaver")}
                    active={tokenSaver}
                    onClick={() => onTokenSaverChange(!tokenSaver)}
                  />
                </div>

                {/* Thinking level selector */}
                <div className="mt-2 border-t border-slate-100 px-2 pt-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-slate-600">
                    <Brain size={14} />
                    {translate(lang, "thinking")}
                  </div>
                  <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1">
                    {LEVELS.map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => onThinkingChange(level)}
                        className={`rounded-lg py-1 text-[11.5px] font-medium transition ${
                          thinkingLevel === level
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {LEVEL_LABELS[lang][level]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Subtle active chips preview (only shows enabled skills cleanly) */}
          <div className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-hidden sm:flex">
            {webSearch && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">
                <Globe size={12} /> {translate(lang, "webSearch")}
              </span>
            )}
            {deepResearch && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">
                <Telescope size={12} /> {translate(lang, "deepResearch")}
              </span>
            )}
            {terminal && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">
                <Terminal size={12} /> {translate(lang, "terminal")}
              </span>
            )}
            {codeMode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[12px] text-slate-700">
                <Code2 size={12} /> {translate(lang, "codeIde")}
              </span>
            )}
            {tokenSaver && activeSkillsCount === 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 text-[12px] text-slate-400">
                <Sparkles size={12} /> {translate(lang, "tokenSaver")}
              </span>
            )}
          </div>
          <div className="flex-1 sm:hidden" />

          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={translate(lang, "stop")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-700"
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={disabled || (!value.trim() && attachments.length === 0)}
              aria-label={translate(lang, "send")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-700 disabled:bg-slate-200 disabled:text-slate-400"
            >
              <ArrowUp size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SkillToggle({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition ${
        active
          ? "bg-slate-900 text-white"
          : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      <span className={active ? "text-white" : "text-slate-500"}>{icon}</span>
      <span className="flex-1 text-start">{label}</span>
      <span
        className={`h-2 w-2 rounded-full ${active ? "bg-emerald-400" : "bg-slate-200"}`}
      />
    </button>
  );
}
