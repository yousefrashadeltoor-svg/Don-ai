"use client";

import { memo, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import { Check, Code2, Copy, Expand, Eye, FolderOpen, X } from "lucide-react";

function extractText(node: ReactNode): string {
  if (node == null || node === false || node === true) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (typeof node === "object" && node !== null && "props" in node) {
    const props = (node as unknown as { props?: { children?: ReactNode } }).props;
    return extractText(props?.children);
  }
  return "";
}

function extractClassName(node: ReactNode): string {
  if (node == null || typeof node !== "object" || Array.isArray(node)) return "";
  const props = (node as unknown as { props?: { className?: string; children?: ReactNode } }).props;
  if (!props) return "";
  if (props.className) return props.className;
  return extractClassName(props.children);
}

/** Rich languages that can be rendered visually inside the chat (not just shown as code). */
function visualKind(lang: string, raw: string): "svg" | "html" | "none" {
  const l = lang.toLowerCase();
  if (l === "svg" || raw.trim().startsWith("<svg")) return "svg";
  if (l === "html" || l === "htm" || l === "html+css" || l === "jsx-preview") return "html";
  return "none";
}

function wrapVisual(kind: "svg" | "html", raw: string): string {
  const base = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  :root{color-scheme:light}html,body{margin:0;padding:0;background:#fff;font-family:ui-sans-serif,system-ui,"Segoe UI",sans-serif;color:#0f172a}
  body{padding:14px;display:flex;align-items:center;justify-content:center;min-height:100%}
  svg{max-width:100%;height:auto}img{max-width:100%}table{border-collapse:collapse}
  </style></head><body>`;
  if (kind === "svg" && !raw.trim().startsWith("<svg")) {
    return `${base}${raw}</body></html>`;
  }
  if (kind === "html" && !/<!doctype|<html/i.test(raw)) {
    return `${base}${raw}</body></html>`;
  }
  return raw;
}

function MediaEmbed({ src, alt }: { src: string; alt?: string }) {
  const lower = src.toLowerCase();
  const [zoom, setZoom] = useState(false);
  if (/\.(mp4|webm|mov|m4v|ogv)(\?|$)/.test(lower)) {
    return (
      <video src={src} controls className="my-3 max-h-[420px] w-full rounded-2xl border border-slate-200 bg-black" />
    );
  }
  if (/\.(mp3|wav|ogg|oga|flac|m4a|aac|opus)(\?|$)/.test(lower)) {
    return <audio src={src} controls className="my-3 w-full" />;
  }
  if (/\.pdf(\?|$)/.test(lower)) {
    return (
      <object data={src} type="application/pdf" className="my-3 h-[520px] w-full rounded-2xl border border-slate-200">
        <a href={src} target="_blank" rel="noreferrer" className="text-slate-700 underline">
          Open PDF
        </a>
      </object>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt ?? ""}
        loading="lazy"
        onClick={() => setZoom(true)}
        className="my-3 max-h-[440px] cursor-zoom-in rounded-2xl border border-slate-200 object-contain"
      />
      {zoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-6 backdrop-blur-sm"
          onClick={() => setZoom(false)}
        >
          <button
            type="button"
            className="absolute end-5 top-5 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            onClick={() => setZoom(false)}
          >
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt ?? ""} className="max-h-[90vh] max-w-[92vw] rounded-2xl object-contain" />
        </div>
      )}
    </>
  );
}

function CodeBlock({
  children,
  onOpenInIDE,
}: {
  children?: ReactNode;
  onOpenInIDE?: (lang: string, code: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const raw = extractText(children);
  const lang = /language-([\w+-]+)/.exec(extractClassName(children))?.[1] ?? "code";
  const visual = visualKind(lang, raw);
  const [tab, setTab] = useState<"render" | "code">(visual === "none" ? "code" : "render");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">
            {lang}
          </span>
          {visual !== "none" && (
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11.5px]">
              <button
                type="button"
                onClick={() => setTab("render")}
                className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                  tab === "render" ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Eye size={11} /> عرض
              </button>
              <button
                type="button"
                onClick={() => setTab("code")}
                className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                  tab === "code" ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Code2 size={11} /> كود
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "تصغير" : "تكبير"}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <Expand size={13} />
          </button>
          {onOpenInIDE && (
            <button
              type="button"
              onClick={() => onOpenInIDE(lang, raw)}
              title="فتح في بيئة الكودينج"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
            >
              <FolderOpen size={13} /> IDE
            </button>
          )}
          <button
            type="button"
            onClick={copy}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? "تم" : "نسخ"}
          </button>
        </div>
      </div>

      {visual !== "none" && tab === "render" ? (
        <iframe
          title={`${lang} render`}
          sandbox="allow-scripts allow-popups"
          srcDoc={wrapVisual(visual, raw)}
          className="block h-[320px] w-full border-0 bg-white"
        />
      ) : (
        <pre
          dir="ltr"
          className={`hljs overflow-auto bg-white px-3.5 py-3 text-[13px] leading-[1.65] ${
            expanded ? "max-h-[70vh]" : "max-h-[300px]"
          }`}
        >
          {children}
        </pre>
      )}
    </div>
  );
}

function MemoMarkdown({
  content,
  onOpenInIDE,
}: {
  content: string;
  onOpenInIDE?: (lang: string, code: string) => void;
}) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeHighlight, { detect: true, ignoreMissing: true }],
          rehypeKatex,
        ]}
        components={{
          pre: ({ children }) => <CodeBlock onOpenInIDE={onOpenInIDE}>{children}</CodeBlock>,
          a: ({ href, children, ...rest }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              {...rest}
              className="font-medium text-slate-900 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-900"
            >
              {children}
            </a>
          ),
          img: ({ src, alt }) =>
            typeof src === "string" ? <MediaEmbed src={src} alt={alt} /> : null,
          video: ({ src }) =>
            typeof src === "string" ? (
              <video src={src} controls className="my-3 max-h-[420px] w-full rounded-2xl border border-slate-200" />
            ) : null,
          audio: ({ src }) =>
            typeof src === "string" ? <audio src={src} controls className="my-3 w-full" /> : null,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full border-collapse text-[14px]">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-start font-semibold text-slate-900">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-slate-100 px-3 py-2 align-top text-slate-700">{children}</td>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-s-2 border-slate-300 bg-slate-50/80 px-4 py-2 text-slate-600">
              {children}
            </blockquote>
          ),
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1 ps-5 marker:text-slate-400">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1 ps-5 marker:text-slate-500">{children}</ol>
          ),
          h1: ({ children }) => (
            <h1 className="mb-2 mt-4 text-[21px] font-bold tracking-tight text-slate-950">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-4 text-[18px] font-semibold tracking-tight text-slate-900">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1.5 mt-3 text-[16px] font-semibold text-slate-900">{children}</h3>
          ),
          p: ({ children }) => (
            <p className="my-2 whitespace-pre-wrap leading-[1.75] text-slate-800">{children}</p>
          ),
          code: ({ children }) => (
            <code
              dir="ltr"
              className="rounded-md border border-slate-200/80 bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-900"
            >
              {children}
            </code>
          ),
          hr: () => <hr className="my-4 border-slate-200" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export default memo(MemoMarkdown);
export { MediaEmbed };
