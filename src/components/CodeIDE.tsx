"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  FilePlus,
  FileText,
  FolderPlus,
  Loader2,
  Monitor,
  Pencil,
  RefreshCw,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from "lucide-react";
import FileIcon from "./FileIcon";
import Markdown from "./Markdown";
import { previewKind } from "@/lib/file-icons";
import { translate, type Lang } from "@/lib/i18n";

interface TreeNode {
  name: string;
  path: string;
  type: "file" | "dir";
  size: number;
  children?: TreeNode[];
}

interface CodeIDEProps {
  lang: Lang;
  initialFile?: string | null;
  initialMode?: "code" | "split" | "preview";
  refreshSignal?: number;
  onClose: () => void;
  onNotify?: (text: string) => void;
}

type ViewMode = "code" | "split" | "preview";
const LINE_H = 22;

/** Collect directories so the user can pick the real project root (fixes sub-folder previews). */
function collectDirs(nodes: TreeNode[], out: string[] = [], depth = 0): string[] {
  if (depth > 3) return out;
  for (const n of nodes) {
    if (n.type === "dir") {
      out.push(n.path);
      if (n.children) collectDirs(n.children, out, depth + 1);
    }
  }
  return out;
}

function findEntryHtml(nodes: TreeNode[], root: string): string | null {
  const prefix = root && root !== "." ? `${root}/` : "";
  for (const n of nodes) {
    if (n.type === "file" && n.path === `${prefix}index.html`) return n.path;
  }
  for (const n of nodes) {
    if (n.type === "file" && /\.html?$/i.test(n.path) && n.path.startsWith(prefix)) return n.path;
  }
  for (const n of nodes) {
    if (n.children) {
      const found = findEntryHtml(n.children, root);
      if (found) return found;
    }
  }
  return null;
}

export default function CodeIDE({
  lang,
  initialFile,
  initialMode = "split",
  refreshSignal = 0,
  onClose,
  onNotify,
}: CodeIDEProps) {
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [loadingTree, setLoadingTree] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(["."]));
  const [tabs, setTabs] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [buffers, setBuffers] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<ViewMode>(initialMode);
  const [root, setRoot] = useState(".");
  const [entry, setEntry] = useState("index.html");
  const [previewTarget, setPreviewTarget] = useState<"project" | "file">("project");
  const [previewNonce, setPreviewNonce] = useState(0);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [showExplorer, setShowExplorer] = useState(true);
  const [status, setStatus] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const renameCommitRef = useRef(false);

  const loadTree = useCallback(async (silent = false) => {
    if (!silent) setLoadingTree(true);
    try {
      const res = await fetch("/api/files", { cache: "no-store" });
      const data = await res.json();
      if (data.ok) setTree(data.tree ?? []);
    } catch {
      /* ignore */
    } finally {
      setLoadingTree(false);
    }
  }, []);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  // React to external changes (AI wrote/edited files, uploads, terminal commands)
  useEffect(() => {
    if (refreshSignal <= 0) return;
    void loadTree(true);
    setPreviewNonce((n) => n + 1);
    if (active && !dirty.has(active)) {
      void fetch(`/api/files?path=${encodeURIComponent(active)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (d.ok) setBuffers((prev) => ({ ...prev, [active]: d.content ?? "" }));
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  const openFile = useCallback(
    async (filePath: string) => {
      setActive(filePath);
      setTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
      const fileKind = previewKind(filePath);
      const isReadableText = ["code", "text", "markdown", "html"].includes(fileKind);
      if (!isReadableText) {
        setPreviewTarget("file");
        setStatus(`${filePath} · معاينة مباشرة`);
        return;
      }
      // Instant open from cache; only fetch text files when unknown or stale.
      if (buffers[filePath] !== undefined) {
        if (fileKind === "html") {
          setPreviewTarget("file");
          setEntry(filePath);
        }
        return;
      }
      setStatus(`فتح ${filePath}…`);
      try {
        const res = await fetch(`/api/files?path=${encodeURIComponent(filePath)}`, { cache: "no-store" });
        const data = await res.json();
        if (data.ok) {
          setBuffers((prev) => ({ ...prev, [filePath]: data.content ?? "" }));
          const kind = previewKind(filePath);
          if (kind === "html") {
            setPreviewTarget("file");
            setEntry(filePath);
          }
          setStatus(`${filePath} · ${(data.content ?? "").split("\n").length} سطر`);
        } else {
          setStatus(data.error ?? "تعذّر فتح الملف");
        }
      } catch {
        setStatus("تعذّر فتح الملف");
      }
    },
    [buffers],
  );

  useEffect(() => {
    if (initialFile) void openFile(initialFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  // Auto-detect project entry whenever the tree or root changes
  useEffect(() => {
    const found = findEntryHtml(tree, root);
    if (found) setEntry(found);
    if (root !== "." && found === null) setEntry(`${root}/index.html`);
  }, [tree, root]);

  const dirs = useMemo(() => collectDirs(tree), [tree]);

  const saveFile = useCallback(
    async (target?: string) => {
      const file = target ?? active;
      if (!file) return;
      setSaving(true);
      try {
        const res = await fetch("/api/files", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "write", path: file, content: buffers[file] ?? "" }),
        });
        const data = await res.json();
        if (data.ok) {
          setDirty((prev) => {
            const next = new Set(prev);
            next.delete(file);
            return next;
          });
          setPreviewNonce((n) => n + 1);
          setStatus(`تم الحفظ · ${data.result?.path} (+${data.result?.added ?? 0} -${data.result?.removed ?? 0})`);
          void loadTree(true);
        } else {
          setStatus(data.error ?? "فشل الحفظ");
        }
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "فشل الحفظ");
      } finally {
        setSaving(false);
      }
    },
    [active, buffers, loadTree],
  );

  const createFile = async () => {
    const name = window.prompt(
      lang === "ar" ? "مسار الملف الجديد (مثل index.html أو src/app.js)" : "New file path",
      root === "." ? "index.html" : `${root}/index.html`,
    );
    if (!name?.trim()) return;
    const response = await fetch("/api/files", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "write", path: name.trim(), content: "" }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      setStatus(result.error ?? `فشل إنشاء الملف (HTTP ${response.status})`);
      return;
    }
    await loadTree(true);
    setBuffers((prev) => ({ ...prev, [name.trim()]: "" }));
    void openFile(name.trim());
  };

  const createFolder = async () => {
    const name = window.prompt(lang === "ar" ? "مسار المجلد" : "Folder path", root === "." ? "assets" : `${root}/assets`);
    if (!name?.trim()) return;
    const response = await fetch("/api/files", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "mkdir", path: name.trim() }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      setStatus(result.error ?? `فشل إنشاء المجلد (HTTP ${response.status})`);
      return;
    }
    await loadTree(true);
  };

  const removeNode = async (nodePath: string) => {
    if (!window.confirm(lang === "ar" ? `حذف ${nodePath}؟` : `Delete ${nodePath}?`)) return;
    try {
      const response = await fetch("/api/files", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete", path: nodePath }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        setStatus(result.error ?? `فشل الحذف (HTTP ${response.status})`);
        return;
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "فشل الحذف");
      return;
    }
    const removed = (value: string) => value === nodePath || value.startsWith(`${nodePath}/`);
    setTabs((prev) => prev.filter((t) => !removed(t)));
    setBuffers((prev) => Object.fromEntries(Object.entries(prev).filter(([path]) => !removed(path))));
    setDirty((prev) => new Set([...prev].filter((path) => !removed(path))));
    if (active && removed(active)) setActive(null);
    await loadTree(true);
    setPreviewNonce((n) => n + 1);
    setStatus(`تم حذف ${nodePath}`);
  };

  const commitRename = async (from: string) => {
    if (renameCommitRef.current) return;
    renameCommitRef.current = true;
    const rawTo = renameValue.trim();
    setRenaming(null);
    const slash = from.lastIndexOf("/");
    const to = rawTo.includes("/") || slash < 0 ? rawTo : `${from.slice(0, slash + 1)}${rawTo}`;
    if (!to || to === from) { renameCommitRef.current = false; return; }
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "rename", path: from, to }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setStatus(data.error ?? `فشلت إعادة التسمية (HTTP ${res.status})`);
        return;
      }
      const remapPath = (value: string) =>
        value === from ? data.path : value.startsWith(`${from}/`) ? `${data.path}${value.slice(from.length)}` : value;
      setBuffers((prev) => {
        const next = { ...prev };
        for (const [oldPath, value] of Object.entries(prev)) {
          const nextPath = remapPath(oldPath);
          if (nextPath !== oldPath) {
            next[nextPath] = value;
            delete next[oldPath];
          }
        }
        return next;
      });
      setTabs((prev) => prev.map(remapPath));
      setDirty((prev) => new Set([...prev].map(remapPath)));
      setActive((prev) => (prev ? remapPath(prev) : prev));
      setRoot((prev) => (prev === "." ? prev : remapPath(prev)));
      setEntry((prev) => remapPath(prev));
      await loadTree(true);
      setStatus(`تمت إعادة التسمية إلى ${data.path}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "فشلت إعادة التسمية");
    } finally {
      renameCommitRef.current = false;
    }
  };

  const exportProject = async (format: "zip" | "html" | "cloud") => {
    setExporting(format);
    setStatus(format === "zip" ? "جارٍ ضغط المشروع…" : format === "html" ? "جارٍ بناء HTML مستقل…" : "جارٍ النشر سحابيًا…");
    try {
      if (format === "cloud") {
        const zipRes = await fetch(`/api/files/export?format=zip&path=${encodeURIComponent(root === "." ? "" : root)}`);
        if (!zipRes.ok) {
          const err = await zipRes.json().catch(() => ({}));
          setStatus(err.error ?? `فشل ضغط المشروع (HTTP ${zipRes.status})`);
          return;
        }
        const blob = await zipRes.blob();
        const upload = new FormData();
        upload.append("file", blob, "don-project.zip");
        const up = await fetch("/api/upload", { method: "POST", body: upload });
        const upData = await up.json().catch(() => ({}));
        if (!up.ok || !upData.ok || !upData.attachment?.workspacePath) {
          setStatus(upData.error ?? `فشل تجهيز الملف للنشر (HTTP ${up.status})`);
          return;
        }
        const pub = await fetch(`/api/files/export?format=cloud&path=${encodeURIComponent(upData.attachment.workspacePath)}`);
        const pubData = await pub.json().catch(() => ({}));
        if (pub.ok && pubData.ok) {
          setStatus(`تم النشر: ${pubData.url}`);
          onNotify?.(pubData.url);
          window.open(pubData.url, "_blank", "noopener");
        } else {
          setStatus(pubData.error ?? `فشل النشر (HTTP ${pub.status})`);
        }
        return;
      }
      const url =
        format === "zip"
          ? `/api/files/export?format=zip&path=${encodeURIComponent(root === "." ? "" : root)}`
          : `/api/files/export?format=html&path=${encodeURIComponent(entry)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setStatus(err?.error ?? `HTTP ${res.status}`);
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") ?? "";
      const nameMatch = /filename="?([^"]+)"?/.exec(disposition);
      const fileName =
        nameMatch?.[1] ?? (format === "zip" ? "don-project.zip" : "don-standalone.html");
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
      setStatus(`تم تنزيل ${fileName} (${(blob.size / 1024).toFixed(1)} KB)`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "فشل التصدير");
    } finally {
      setExporting(null);
    }
  };

  const uploadFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    let uploaded = 0;
    let failure = "";
    for (const file of Array.from(files)) {
      try {
        const form = new FormData();
        form.append("file", file);
        const response = await fetch("/api/upload", { method: "POST", body: form });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) {
          failure = result.error ?? `فشل رفع ${file.name} (HTTP ${response.status})`;
          break;
        }
        uploaded += 1;
      } catch (error) {
        failure = error instanceof Error ? error.message : `فشل رفع ${file.name}`;
        break;
      }
    }
    await loadTree(true);
    setPreviewNonce((n) => n + 1);
    setStatus(failure ? `تم رفع ${uploaded} من ${files.length} ملف · ${failure}` : `تم رفع ${uploaded} من ${files.length} ملف إلى workspace/uploads`);
  };

  /* ─────────────────────────── explorer ─────────────────────────── */

  const renderTree = (nodes: TreeNode[], depth = 0) =>
    nodes.map((node) => {
      const isDir = node.type === "dir";
      const isOpen = expanded.has(node.path);
      return (
        <div key={node.path}>
          <div
            style={{ paddingInlineStart: 6 + depth * 12 }}
            className={`group flex cursor-pointer items-center gap-1.5 rounded-md pe-1.5 py-[5px] text-[13px] ${
              active === node.path ? "bg-slate-200 text-slate-950" : "text-slate-700 hover:bg-slate-100"
            }`}
            onClick={() => {
              if (isDir) {
                setExpanded((prev) => {
                  const next = new Set(prev);
                  if (next.has(node.path)) next.delete(node.path);
                  else next.add(node.path);
                  return next;
                });
              } else {
                void openFile(node.path);
              }
            }}
          >
            {isDir ? (
              isOpen ? <ChevronDown size={12} className="shrink-0 text-slate-400" /> : <ChevronRight size={12} className="shrink-0 text-slate-400" />
            ) : (
              <span className="w-3 shrink-0" />
            )}
            <FileIcon name={node.name} isDir={isDir} size={15} />
            {renaming === node.path ? (
              <input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={() => { if (!renameCommitRef.current) void commitRename(node.path); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
                  if (e.key === "Escape") { e.preventDefault(); setRenameValue(""); setRenaming(null); }
                }}
                onClick={(e) => e.stopPropagation()}
                className="min-w-0 flex-1 rounded border border-slate-400 bg-white px-1 text-[12.5px] outline-none"
              />
            ) : (
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
            )}
            <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
              <button
                type="button"
                title="إعادة تسمية"
                onClick={(e) => {
                  e.stopPropagation();
                  setRenaming(node.path);
                  setRenameValue(node.name);
                }}
                className="rounded p-0.5 text-slate-400 hover:bg-white hover:text-slate-900"
              >
                <Pencil size={11} />
              </button>
              <button
                type="button"
                title="حذف"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeNode(node.path);
                }}
                className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 size={11} />
              </button>
            </span>
          </div>
          {isDir && isOpen && node.children ? renderTree(node.children, depth + 1) : null}
        </div>
      );
    });

  /* ─────────────────────────── editor ─────────────────────────── */

  const content = active ? buffers[active] ?? "" : "";
  const lines = content.split("\n");
  const kind = active ? previewKind(active) : "code";
  const isTextFile = kind === "code" || kind === "text" || kind === "markdown" || kind === "html";
  const previewUrl = (file: string) => `/api/preview/${file}?v=${previewNonce}`;

  const renderFilePreview = () => {
    if (!active) return null;
    const url = previewUrl(active);
    if (kind === "image" || (kind === "html" && /\.svg$/i.test(active))) {
      return (
        <div className="flex h-full items-center justify-center overflow-auto bg-[repeating-conic-gradient(#f8fafc_0%_25%,#fff_0%_50%)] bg-[length:18px_18px] p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={active} className="max-h-full max-w-full object-contain" />
        </div>
      );
    }
    if (kind === "video") {
      return (
        <div className="flex h-full items-center justify-center bg-slate-950 p-4">
          <video src={url} controls className="max-h-full max-w-full rounded-xl" />
        </div>
      );
    }
    if (kind === "audio") {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
          <FileText size={28} className="text-slate-400" />
          <audio src={url} controls className="w-full max-w-md" />
        </div>
      );
    }
    if (kind === "pdf") {
      return <iframe title={active} src={url} className="h-full w-full border-0 bg-white" />;
    }
    if (kind === "markdown") {
      return (
        <div className="h-full overflow-auto bg-white p-5">
          <Markdown content={content} />
        </div>
      );
    }
    if (kind === "html") {
      return <iframe title={active} src={url} className="h-full w-full border-0 bg-white" />;
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
        <FileCode2 size={26} />
        <p className="text-[13.5px]">ملف نصي/ثنائي — يُعرض في المحرر</p>
      </div>
    );
  };

  return (
    <section
      className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-white"
      dir="ltr"
    >
      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <button
          type="button"
          onClick={() => setShowExplorer((v) => !v)}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200/70"
          title="Files"
        >
          <FileCode2 size={15} />
        </button>

        <select
          value={root}
          onChange={(e) => {
            setRoot(e.target.value);
            setPreviewTarget("project");
            setPreviewNonce((n) => n + 1);
          }}
          className="max-w-[190px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-[12.5px] text-slate-700 outline-none"
          title="Project root"
        >
          <option value=".">/ (workspace root)</option>
          {dirs.map((d) => (
            <option key={d} value={d}>
              /{d}
            </option>
          ))}
        </select>

        <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[12px]">
          {(["code", "split", "preview"] as ViewMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-2.5 py-1 capitalize transition ${
                mode === m ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {mode !== "code" && (
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[12px]">
            <button
              type="button"
              onClick={() => setPreviewTarget("project")}
              className={`rounded-md px-2 py-1 transition ${
                previewTarget === "project" ? "bg-slate-200 text-slate-900" : "text-slate-500"
              }`}
            >
              Project
            </button>
            <button
              type="button"
              onClick={() => setPreviewTarget("file")}
              disabled={!active}
              className={`rounded-md px-2 py-1 transition disabled:opacity-40 ${
                previewTarget === "file" ? "bg-slate-200 text-slate-900" : "text-slate-500"
              }`}
            >
              This file
            </button>
          </div>
        )}

        <div className="ms-auto flex flex-wrap items-center gap-1">
          {active && (
            <button
              type="button"
              onClick={() => void saveFile()}
              disabled={saving}
              className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
              Save
            </button>
          )}
          <button
            type="button"
            onClick={() => void exportProject("zip")}
            disabled={exporting !== null}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12px] text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            title="Download project as .zip"
          >
            {exporting === "zip" ? <Loader2 size={12} className="animate-spin" /> : <FileArchive size={12} />}
            ZIP
          </button>
          <button
            type="button"
            onClick={() => void exportProject("html")}
            disabled={exporting !== null}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12px] text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            title="Download as one self-contained HTML file"
          >
            {exporting === "html" ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
            HTML
          </button>
          <button
            type="button"
            onClick={() => {
              const ok = window.confirm(lang === "ar"
                ? "سيتم رفع ملف ZIP إلى مضيف عام خارجي وإنشاء رابط يمكن لأي شخص يملكه فتحه. لا ترفع أسرارًا أو ملفات خاصة. هل تريد المتابعة؟"
                : "This uploads the ZIP to a public third-party file host. Anyone with the link may access it. Do not publish secrets or private files. Continue?");
              if (ok) void exportProject("cloud");
            }}
            disabled={exporting !== null}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12px] text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            title="Publish zip to a public cloud host (no account)"
          >
            {exporting === "cloud" ? <Loader2 size={12} className="animate-spin" /> : <CloudUpload size={12} />}
            Cloud
          </button>
          <button
            type="button"
            onClick={() => {
              void loadTree(true);
              setPreviewNonce((n) => n + 1);
            }}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70"
            title="Refresh"
          >
            <RefreshCw size={13} className={loadingTree ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70"
            title={translate(lang, "cancel")}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className={`flex min-h-0 flex-1 ${mode === "split" ? "flex-col xl:flex-row" : "flex-row"}`}>
        {showExplorer && (
          <div className="hidden w-[212px] shrink-0 flex-col border-e border-slate-200 bg-slate-50/70 xl:flex">
            <div className="flex items-center justify-between border-b border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <span>Explorer</span>
              <span className="flex items-center gap-0.5">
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
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  title="رفع ملفات"
                  className="rounded p-1 hover:bg-slate-200/70 hover:text-slate-900"
                >
                  <CloudUpload size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => void createFile()}
                  title="ملف جديد"
                  className="rounded p-1 hover:bg-slate-200/70 hover:text-slate-900"
                >
                  <FilePlus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => void createFolder()}
                  title="مجلد جديد"
                  className="rounded p-1 hover:bg-slate-200/70 hover:text-slate-900"
                >
                  <FolderPlus size={12} />
                </button>
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-1">
              {loadingTree && tree.length === 0 ? (
                <p className="p-3 text-center text-[12px] text-slate-400">جارٍ التحميل…</p>
              ) : tree.length === 0 ? (
                <p className="p-3 text-center text-[12px] text-slate-400">
                  مساحة العمل فارغة — اطلب من Don AI إنشاء مشروع أو ارفع ملفات.
                </p>
              ) : (
                renderTree(tree)
              )}
            </div>
          </div>
        )}

        {/* Editor column */}
        {mode !== "preview" && (
          <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${mode === "split" ? "min-h-[300px] border-b border-slate-200 xl:border-b-0 xl:border-e" : ""}`}>
            <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-1 pt-1">
              {tabs.length === 0 && (
                <span className="px-3 py-1.5 text-[12px] text-slate-400">لا يوجد ملف مفتوح</span>
              )}
              {tabs.map((tab) => (
                <div
                  key={tab}
                  onClick={() => setActive(tab)}
                  className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 py-1 text-[12px] ${
                    active === tab
                      ? "border-slate-200 bg-white text-slate-900"
                      : "border-transparent text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  <FileIcon name={tab} size={13} />
                  <span className="max-w-[120px] truncate">{tab.split("/").pop()}</span>
                  {dirty.has(tab) && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTabs((prev) => prev.filter((t) => t !== tab));
                      if (active === tab) setActive(tabs.find((t) => t !== tab) ?? null);
                    }}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>

            {active && isTextFile ? (
              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-white">
                <div className="flex min-w-full">
                  {/* Line-number gutter scrolls with the same container → always aligned */}
                  <div
                    aria-hidden
                    className="sticky start-0 z-10 shrink-0 select-none border-e border-slate-100 bg-slate-50 px-2 text-end font-mono text-[12.5px] leading-[22px] text-slate-400"
                    style={{ paddingTop: 10, paddingBottom: 40, minWidth: 44 }}
                  >
                    {lines.map((_, i) => (
                      <div key={i}>{i + 1}</div>
                    ))}
                  </div>
                  <textarea
                    value={content}
                    wrap="off"
                    spellCheck={false}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBuffers((prev) => ({ ...prev, [active]: v }));
                      setDirty((prev) => new Set(prev).add(active));
                    }}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                        e.preventDefault();
                        void saveFile();
                      }
                      if (e.key === "Tab") {
                        e.preventDefault();
                        const el = e.currentTarget;
                        const start = el.selectionStart;
                        const end = el.selectionEnd;
                        const next = `${content.slice(0, start)}  ${content.slice(end)}`;
                        setBuffers((prev) => ({ ...prev, [active]: next }));
                        setDirty((prev) => new Set(prev).add(active));
                        requestAnimationFrame(() => {
                          el.selectionStart = el.selectionEnd = start + 2;
                        });
                      }
                    }}
                    className="min-w-full flex-1 resize-none bg-transparent px-3 font-mono text-[13px] leading-[22px] text-slate-900 outline-none"
                    style={{
                      height: Math.max(lines.length, 24) * LINE_H + 48,
                      paddingTop: 10,
                      whiteSpace: "pre",
                      overflowX: "auto",
                      overflowY: "hidden",
                    }}
                  />
                </div>
              </div>
            ) : active ? (
              renderFilePreview()
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-400">
                <FileCode2 size={26} />
                <p className="text-[13px]">اختر ملفًا من المستكشف</p>
              </div>
            )}
          </div>
        )}

        {/* Preview column */}
        {mode !== "code" && (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-slate-100">
            <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-[12px]">
              <Eye size={13} className="text-slate-500" />
              <span className="truncate font-mono text-slate-600">
                {previewTarget === "project" ? entry : active ?? entry}
              </span>
              <div className="ms-auto flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                {(["desktop", "tablet", "mobile"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setViewport(v)}
                    className={`rounded p-1 ${viewport === v ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"}`}
                    title={v}
                  >
                    {v === "desktop" ? <Monitor size={12} /> : v === "tablet" ? <Tablet size={12} /> : <Smartphone size={12} />}
                  </button>
                ))}
              </div>
              <a
                href={previewUrl(previewTarget === "project" ? entry : active ?? entry)}
                target="_blank"
                rel="noreferrer"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                title="فتح في تبويب"
              >
                <Download size={12} className="rotate-180" />
              </a>
            </div>
            <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto p-2.5">
              <iframe
                key={`${previewTarget}-${entry}-${active}-${previewNonce}`}
                title="Live preview"
                src={previewUrl(previewTarget === "project" ? entry : active ?? entry)}
                className={`h-full min-h-[300px] rounded-xl border border-slate-200 bg-white shadow-sm transition-all ${
                  viewport === "mobile" ? "w-[380px]" : viewport === "tablet" ? "w-[760px]" : "w-full"
                }`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="flex shrink-0 items-center gap-3 border-t border-slate-200 bg-slate-50 px-3 py-1 text-[11.5px] text-slate-500">
        <span className="truncate font-mono">{active ?? "—"}</span>
        {active && <span>{lines.length} lines</span>}
        {active && <span>{(new Blob([content]).size / 1024).toFixed(1)} KB</span>}
        {dirty.has(active ?? "") && <span className="text-amber-600">● غير محفوظ</span>}
        <span className="ms-auto truncate">{status}</span>
      </div>
    </section>
  );
}
