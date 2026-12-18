"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Plus, RefreshCw, Search, X } from "lucide-react";
import Logo from "./Logo";
import { translate, type Lang } from "@/lib/i18n";
import type { CatalogProviderLite } from "@/lib/client-types";

interface CatalogBrowserProps {
  lang: Lang;
  onClose: () => void;
  onSelect: (provider: CatalogProviderLite) => void;
}

type Pricing = "all" | "free";
type Sort = "name" | "models" | "verified";

const SOURCE_LABEL: Record<string, string> = {
  curated: "موثّق رسميًا",
  "models.dev": "models.dev",
  openrouter: "OpenRouter",
  litellm: "LiteLLM",
};

/**
 * 500+ provider catalog browser.
 * Loads instantly from curated seeds, then streams in the full open-source
 * registry (models.dev + OpenRouter + LiteLLM) in the background.
 */
export default function CatalogBrowser({ lang, onClose, onSelect }: CatalogBrowserProps) {
  const [providers, setProviders] = useState<CatalogProviderLite[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [stats, setStats] = useState({ providers: 0, models: 0, free: 0 });
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("all");
  const [source, setSource] = useState("all");
  const [apiType, setApiType] = useState("all");
  const [pricing, setPricing] = useState<Pricing>("all");
  const [sort, setSort] = useState<Sort>("verified");
  const [visible, setVisible] = useState(90);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      const fast = await fetch("/api/catalog?fast=1&limit=1", { cache: "no-store" });
      const fastData = await fast.json();
      setGroups(fastData.groups ?? []);
      setStats({
        providers: fastData.catalogProviderCount ?? 0,
        models: fastData.modelCount ?? 0,
        free: fastData.freeModelCount ?? 0,
      });
      setComplete(Boolean(fastData.complete));

      const params = new URLSearchParams({ fast: "1", limit: "1" });
      const full = await fetch(`/api/catalog?${params.toString()}`, { cache: "no-store" });
      const fullData = await full.json();
      setProviders(fullData.providers ?? []);
      setStats({
        providers: fullData.catalogProviderCount ?? 0,
        models: fullData.modelCount ?? 0,
        free: fullData.freeModelCount ?? 0,
      });
      setGroups(fullData.groups ?? []);
      setComplete(Boolean(fullData.complete));

      if (refresh || !fullData.complete) {
        const rebuilt = await fetch("/api/catalog?refresh=1&limit=1", { cache: "no-store" });
        const rebuiltData = await rebuilt.json();
        setProviders(rebuiltData.providers ?? []);
        setGroups(rebuiltData.groups ?? []);
        setStats({
          providers: rebuiltData.catalogProviderCount ?? 0,
          models: rebuiltData.modelCount ?? 0,
          free: rebuiltData.freeModelCount ?? 0,
        });
        setComplete(true);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = providers;
    if (group !== "all") list = list.filter((p) => (p.group ?? "Other") === group);
    if (source !== "all") list = list.filter((p) => p.source === source);
    if (apiType !== "all") list = list.filter((p) => p.apiType === apiType);
    if (pricing === "free") list = list.filter((p) => p.freeTier);
    if (needle) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(needle) ||
          p.id.toLowerCase().includes(needle) ||
          (p.domain ?? "").toLowerCase().includes(needle) ||
          (p.baseUrl ?? "").toLowerCase().includes(needle),
      );
    }
    const sorted = [...list];
    if (sort === "models") sorted.sort((a, b) => b.modelCount - a.modelCount);
    else if (sort === "verified")
      sorted.sort((a, b) => Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
    else sorted.sort((a, b) => a.name.localeCompare(b.name));
    return sorted;
  }, [providers, q, group, source, apiType, pricing, sort]);

  useEffect(() => {
    setVisible(90);
  }, [q, group, source, apiType, pricing, sort]);

  const shown = filtered.slice(0, visible);
  const sources = useMemo(() => ["all", ...new Set(providers.map((p) => p.source))], [providers]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-3 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="flex h-[min(88vh,860px)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          <Search size={17} className="text-slate-700" />
          <h2 className="text-[16px] font-semibold text-slate-900">{translate(lang, "catalog")}</h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-medium text-slate-600">
            {stats.providers || providers.length} {translate(lang, "providersCount")}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[12px] font-medium text-slate-600">
            {stats.models} {translate(lang, "modelsCount")}
          </span>
          {stats.free > 0 && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-medium text-emerald-700">
              {stats.free} {lang === "ar" ? "نموذج مجاني" : "free models"}
            </span>
          )}
          {loading && <Loader2 size={15} className="animate-spin text-slate-400" />}
          {!complete && !loading && (
            <span className="text-[12px] text-slate-500">
              {lang === "ar" ? "جارٍ تحميل الكتالوج الكامل…" : "Loading full catalog…"}
            </span>
          )}
          <div className="ms-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => void load(true)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              title={translate(lang, "refreshModels")}
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800">
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 focus-within:border-slate-400">
            <Search size={15} className="shrink-0 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={lang === "ar" ? "ابحث عن مزود أو رابط API…" : "Search providers or endpoints…"}
              className="w-full bg-transparent text-[14px] text-slate-900 outline-none placeholder:text-slate-400"
            />
            {filtered.length > 0 && (
              <span className="shrink-0 text-[12px] text-slate-400">{filtered.length}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
            <Select value={group} onChange={setGroup} options={[{ v: "all", l: lang === "ar" ? "كل المجموعات" : "All groups" }, ...groups.map((g) => ({ v: g, l: g }))]} />
            <Select value={source} onChange={setSource} options={sources.map((s) => ({ v: s, l: s === "all" ? (lang === "ar" ? "كل المصادر" : "All sources") : SOURCE_LABEL[s] ?? s }))} />
            <Select
              value={apiType}
              onChange={setApiType}
              options={[
                { v: "all", l: lang === "ar" ? "كل البروتوكولات" : "All protocols" },
                { v: "openai-chat", l: "OpenAI Chat" },
                { v: "openai-responses", l: "OpenAI Responses" },
                { v: "anthropic", l: "Anthropic" },
                { v: "gemini", l: "Gemini" },
              ]}
            />
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
              {(["all", "free"] as Pricing[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPricing(p)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    pricing === p ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {p === "all" ? (lang === "ar" ? "كل المزودين" : "All providers") : (lang === "ar" ? "لديه مستوى مجاني" : "Has free tier")}
                </button>
              ))}
            </div>
            <Select
              value={sort}
              onChange={(v) => setSort(v as Sort)}
              options={[
                { v: "verified", l: lang === "ar" ? "الموثّقة أولاً" : "Verified first" },
                { v: "name", l: lang === "ar" ? "الاسم" : "Name" },
                { v: "models", l: lang === "ar" ? "عدد النماذج" : "Model count" },
              ]}
            />
          </div>
        </div>

        {/* Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((p) => (
              <div
                key={p.id}
                className="group flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5 transition hover:border-slate-300 hover:shadow-sm"
              >
                <Logo name={p.name} icon={p.logo} domain={p.domain} size={32} rounded="rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-[13.5px] font-semibold text-slate-900">
                    {p.name}
                    {p.verified && <CheckCircle2 size={12} className="shrink-0 text-emerald-600" />}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500" dir="ltr">
                    {p.baseUrl}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>{p.modelCount > 0 ? `${p.modelCount} ${lang === "ar" ? "نموذج" : "models"}` : SOURCE_LABEL[p.source] ?? p.source}</span>
                    {p.freeTier && (
                      <span className="rounded bg-emerald-50 px-1 text-[10px] font-semibold text-emerald-700">
                        {lang === "ar" ? "مجاني" : "free tier"}
                      </span>
                    )}
                    {p.doc && (
                      <a
                        href={p.doc}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-0.5 hover:text-slate-700"
                      >
                        <ExternalLink size={10} /> docs
                      </a>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(p)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition group-hover:bg-slate-900 group-hover:text-white"
                  title={translate(lang, "add")}
                >
                  <Plus size={15} />
                </button>
              </div>
            ))}
          </div>

          {filtered.length === 0 && !loading && (
            <p className="py-14 text-center text-[14px] text-slate-500">{translate(lang, "noResults")}</p>
          )}

          {visible < filtered.length && (
            <div className="py-4 text-center">
              <button
                type="button"
                onClick={() => setVisible((v) => v + 120)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
              >
                {lang === "ar"
                  ? `عرض المزيد (${filtered.length - visible} متبقٍ)`
                  : `Show more (${filtered.length - visible} left)`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { v: string; l: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="max-w-[190px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] text-slate-700 outline-none hover:bg-slate-50"
    >
      {options.map((o) => (
        <option key={o.v} value={o.v}>
          {o.l}
        </option>
      ))}
    </select>
  );
}
