"use client";

import { useState } from "react";
import { ExternalLink, Globe, X } from "lucide-react";
import { extractDomain, siteFaviconUrl } from "@/lib/logos";
import type { CitationItem } from "@/lib/types";
import type { Lang } from "@/lib/i18n";

interface SourcesStackProps {
  citations: CitationItem[];
  lang: Lang;
  label?: string;
}

function SiteIcon({ url, domain, size = 20 }: { url: string; domain?: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const host = domain || extractDomain(url);
  const src = siteFaviconUrl(host, 64);

  if (broken || !src) {
    return (
      <span
        className="flex shrink-0 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-slate-500"
        style={{ width: size, height: size }}
      >
        <Globe size={Math.max(10, Math.round(size * 0.55))} />
      </span>
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-white shadow-xs"
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={host}
        className="h-full w-full object-contain p-[1px]"
        onError={() => setBroken(true)}
      />
    </span>
  );
}

/**
 * Overlapping stacked official platform logos — grows dynamically as the model
 * searches/browses more sources. Clicking opens a clean drawer displaying EVERY
 * source with its logo, extracted text snippet, and preview image if available.
 */
export default function SourcesStack({ citations, lang, label }: SourcesStackProps) {
  const [open, setOpen] = useState(false);

  if (!citations.length) return null;

  const uniqueDomains: { domain: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const c of citations) {
    const d = c.domain || extractDomain(c.url);
    if (!seen.has(d)) {
      seen.add(d);
      uniqueDomains.push({ domain: d, url: c.url });
    }
  }

  const visible = uniqueDomains.slice(0, 7);
  const overflow = Math.max(0, uniqueDomains.length - visible.length);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group inline-flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
      >
        <span className="flex items-center -space-x-2 rtl:space-x-reverse">
          {visible.map((item) => (
            <SiteIcon key={item.domain} url={item.url} domain={item.domain} size={22} />
          ))}
          {overflow > 0 && (
            <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-white bg-slate-100 px-1 text-[10px] font-semibold text-slate-600">
              +{overflow}
            </span>
          )}
        </span>
        <span>
          {label ??
            (lang === "ar"
              ? `${citations.length} مصادر`
              : `${citations.length} sources`)}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/30 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-s border-slate-200 bg-white shadow-2xl animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
              <Globe size={18} className="text-slate-700" />
              <h3 className="text-[16px] font-semibold text-slate-900">
                {lang === "ar" ? `المصادر (${citations.length})` : `Sources (${citations.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="ms-auto rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {citations.map((c, idx) => {
                const domain = c.domain || extractDomain(c.url);
                return (
                  <a
                    key={`${c.url}-${idx}`}
                    href={c.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="block rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 hover:bg-slate-50/70"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <SiteIcon url={c.url} domain={domain} size={22} />
                      <span className="truncate text-[12.5px] font-medium text-slate-500">
                        {domain}
                      </span>
                      <ExternalLink size={13} className="ms-auto shrink-0 text-slate-400" />
                    </div>
                    <p className="text-[14.5px] font-semibold leading-snug text-slate-900">
                      {c.title || domain}
                    </p>
                    {c.image && (
                      <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={c.image}
                          alt={c.title ?? domain}
                          className="max-h-40 w-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                      </div>
                    )}
                    {(c.content || c.snippet) && (
                      <p className="mt-2 line-clamp-5 text-[13.5px] leading-relaxed text-slate-600">
                        {c.content || c.snippet}
                      </p>
                    )}
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
