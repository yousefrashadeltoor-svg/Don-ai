"use client";

import { useEffect, useRef, useState } from "react";
import {
  CloudUpload,
  Cpu,
  Download,
  FileArchive,
  HardDrive,
  Play,
  RotateCcw,
  Terminal as TerminalIcon,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { translate, type Lang } from "@/lib/i18n";

interface TerminalPanelProps {
  lang: Lang;
  wide?: boolean;
  onClose: () => void;
  onFilesChanged?: () => void;
  onNotify?: (text: string) => void;
}

interface Run {
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  cwd: string;
  timedOut?: boolean;
}

const QUICK = [
  "ls -la",
  "pwd",
  "uname -a",
  "node -v && npm -v",
  "python3 --version",
  "git --version",
  "curl -s https://api.github.com/zen",
  "df -h . | tail -1",
  "du -sh * 2>/dev/null | head",
  "ps aux | head -5",
];

/**
 * Full-power Linux terminal: persistent cwd, command history, quick commands,
 * internet access, workspace stats, zip export and no-account cloud publishing.
 */
export default function TerminalPanel({
  lang,
  wide,
  onClose,
  onFilesChanged,
  onNotify,
}: TerminalPanelProps) {
  const [command, setCommand] = useState("");
  const [cwd, setCwd] = useState(".");
  const [runs, setRuns] = useState<Run[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [runtime, setRuntime] = useState<Record<string, unknown> | null>(null);
  const [stats, setStats] = useState<{ files: number; bytes: number } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadInfo = async () => {
    try {
      const [termRes, filesRes] = await Promise.all([
        fetch("/api/terminal", { cache: "no-store" }),
        fetch("/api/files?stats=1", { cache: "no-store" }).catch(() => null),
      ]);
      const data = await termRes.json();
      if (data.runtime) setRuntime(data.runtime);
      if (filesRes) {
        const fd = await filesRes.json().catch(() => null);
        if (fd?.stats) setStats(fd.stats);
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void loadInfo();
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [runs]);

  const run = async (override?: string) => {
    const cmd = (override ?? command).trim();
    if (!cmd || busy) return;
    if (!override) setCommand("");
    setHistory((prev) => [cmd, ...prev.filter((h) => h !== cmd)].slice(0, 60));
    setHistIdx(-1);
    setBusy(true);
    try {
      const res = await fetch("/api/terminal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command: cmd, cwd }),
      });
      const data = await res.json();
      const r = data.result ?? {};
      const nextCwd = r.relativeCwd ?? cwd;
      setCwd(nextCwd);
      setRuns((prev) => [
        ...prev,
        {
          command: cmd,
          stdout: r.stdout ?? "",
          stderr: r.stderr ?? data.error ?? "",
          exitCode: r.exitCode ?? null,
          durationMs: r.durationMs ?? 0,
          cwd: nextCwd,
          timedOut: Boolean(r.timedOut),
        },
      ]);
      onFilesChanged?.();
      void loadInfo();
    } catch (error) {
      setRuns((prev) => [
        ...prev,
        {
          command: cmd,
          stdout: "",
          stderr: error instanceof Error ? error.message : "Execution failed",
          exitCode: null,
          durationMs: 0,
          cwd,
        },
      ]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const exportZip = async () => {
    setBusyAction("zip");
    try {
      const res = await fetch("/api/files/export?format=zip");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "don-workspace.zip";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify?.(`ZIP ${(blob.size / 1024).toFixed(1)} KB`);
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : "zip failed");
    } finally {
      setBusyAction(null);
    }
  };

  const publishZip = async () => {
    setBusyAction("cloud");
    try {
      const zipRes = await fetch("/api/files/export?format=zip");
      if (!zipRes.ok) throw new Error(`HTTP ${zipRes.status}`);
      const blob = await zipRes.blob();
      const form = new FormData();
      form.append("file", blob, "don-workspace.zip");
      const up = await fetch("/api/upload", { method: "POST", body: form });
      const upData = await up.json();
      if (!upData.ok) throw new Error(upData.error ?? "upload failed");
      const pub = await fetch(
        `/api/files/export?format=cloud&path=${encodeURIComponent(upData.attachment.workspacePath)}`,
      );
      const pubData = await pub.json();
      if (!pubData.ok) throw new Error(pubData.error ?? "publish failed");
      setRuns((prev) => [
        ...prev,
        {
          command: "publish → cloud",
          stdout: pubData.url,
          stderr: "",
          exitCode: 0,
          durationMs: 0,
          cwd,
        },
      ]);
      onNotify?.(pubData.url);
      window.open(pubData.url, "_blank", "noopener");
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : "publish failed");
    } finally {
      setBusyAction(null);
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusyAction("upload");
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append("file", file);
      await fetch("/api/upload", { method: "POST", body: form }).catch(() => undefined);
    }
    setBusyAction(null);
    onFilesChanged?.();
    void loadInfo();
    setRuns((prev) => [
      ...prev,
      {
        command: `upload ${files.length} file(s)`,
        stdout: "saved to uploads/",
        stderr: "",
        exitCode: 0,
        durationMs: 0,
        cwd,
      },
    ]);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") void run();
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(histIdx + 1, history.length - 1);
      if (next >= 0) {
        setHistIdx(next);
        setCommand(history[next] ?? "");
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = histIdx - 1;
      setHistIdx(next);
      setCommand(next >= 0 ? history[next] ?? "" : "");
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      setRuns([]);
    }
  };

  return (
    <section
      className={`flex h-full min-w-0 flex-col overflow-hidden border-slate-200 bg-white ${
        wide ? "flex-1 border-s" : "w-[min(460px,95vw)] border-s"
      }`}
      dir="ltr"
    >
      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <TerminalIcon size={15} className="text-slate-700" />
        <span className="text-[13.5px] font-semibold text-slate-900">
          {translate(lang, "terminalTitle")}
        </span>
        <span
          className="max-w-[220px] truncate rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] text-slate-600"
          title={cwd}
        >
          /{cwd === "." ? "" : cwd}
        </span>

        <div className="ms-auto flex flex-wrap items-center gap-1">
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              void uploadFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <IconBtn title="رفع ملفات إلى مساحة العمل" onClick={() => fileRef.current?.click()} busy={busyAction === "upload"}>
            <Upload size={13} />
          </IconBtn>
          <IconBtn title="تنزيل مساحة العمل ZIP" onClick={() => void exportZip()} busy={busyAction === "zip"}>
            <FileArchive size={13} />
          </IconBtn>
          <IconBtn title="نشر سحابي عام (بدون حساب)" onClick={() => void publishZip()} busy={busyAction === "cloud"}>
            <CloudUpload size={13} />
          </IconBtn>
          <IconBtn title="إعادة الضبط إلى الجذر" onClick={() => setCwd(".")}>
            <RotateCcw size={13} />
          </IconBtn>
          <IconBtn title="مسح المخرجات (Ctrl+L)" onClick={() => setRuns([])}>
            <Trash2 size={13} />
          </IconBtn>
          <IconBtn title={translate(lang, "cancel")} onClick={onClose}>
            <X size={15} />
          </IconBtn>
        </div>
      </div>

      {/* Runtime info */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-100 bg-white px-3 py-1.5 text-[11px] text-slate-500">
        {runtime && (
          <>
            <span className="inline-flex items-center gap-1">
              <Cpu size={11} /> {String(runtime.cpus)} vCPU
            </span>
            <span className="inline-flex items-center gap-1">
              <HardDrive size={11} /> {String(runtime.memory)}
            </span>
            <span className="truncate font-mono">{String(runtime.platform)}</span>
            <span className="rounded bg-emerald-50 px-1.5 py-px font-medium text-emerald-700">
              internet ✓
            </span>
          </>
        )}
        {stats && (
          <span className="ms-auto">
            {stats.files} files · {(stats.bytes / 1024).toFixed(0)} KB
          </span>
        )}
      </div>

      {/* Quick commands */}
      <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50/60 px-3 py-2">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void run(q)}
            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Output */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#0b1220] p-3.5 font-mono text-[13px] leading-relaxed text-slate-100">
        {runs.length === 0 && (
          <p className="text-slate-400">
            # Don AI Linux workspace — real persistent shell with internet access.
            <br /># cwd persists between commands · Ctrl+L clears · ↑/↓ history
          </p>
        )}
        {runs.map((item, idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-emerald-300">
              <span className="text-slate-500">/{item.cwd === "." ? "" : item.cwd} $</span>
              <span className="min-w-0 flex-1 break-all">{item.command}</span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10.5px] ${
                  item.exitCode === 0 && !item.timedOut
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/20 text-rose-300"
                }`}
              >
                {item.timedOut ? "timeout" : item.exitCode ?? "err"} · {item.durationMs}ms
              </span>
            </div>
            {item.stdout && (
              <pre className="max-h-[46vh] overflow-auto whitespace-pre-wrap break-words text-slate-200">
                {item.stdout}
              </pre>
            )}
            {item.stderr && (
              <pre className="max-h-[30vh] overflow-auto whitespace-pre-wrap break-words text-rose-300">
                {item.stderr}
              </pre>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-slate-200 bg-white p-2.5">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-slate-400 focus-within:bg-white">
          <span className="font-mono text-[13px] font-semibold text-slate-500">$</span>
          <input
            ref={inputRef}
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={handleKey}
            placeholder={translate(lang, "commandPlaceholder")}
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent font-mono text-[13.5px] text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={() => void run()}
            disabled={busy || !command.trim()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-slate-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Play size={14} />
          </button>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <Download size={11} />
          {lang === "ar"
            ? "مساحة عمل حقيقية دائمة مع إنترنت — الملفات مرتبطة مباشرة ببيئة الكودينج والمعاينة الحية."
            : "Real persistent workspace with internet — files are shared with the IDE and live preview."}
        </p>
      </div>
    </section>
  );
}

function IconBtn({
  title,
  onClick,
  children,
  busy,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={busy}
      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50"
    >
      {busy ? <span className="block h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" /> : children}
    </button>
  );
}
