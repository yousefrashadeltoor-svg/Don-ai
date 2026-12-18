"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Filter, RefreshCw, Search } from "lucide-react";
import Logo from "./Logo";
import { translate, type Lang } from "@/lib/i18n";
import type { ModelLite, ProviderLite } from "@/lib/client-types";

interface ModelPickerProps {
  provider: ProviderLite | null;
  models: ModelLite[];
  value: string;
  onChange: (modelId: string) => void;
  onRefresh: () => void;
  refreshing?: boolean;
  lang: Lang;
}

type PricingFilter = "all" | "free" | "paid" | "unknown";
type CapFilter = "all" | "reasoning" | "vision" | "tools";

/** Model picker with real filters (free / paid / reasoning / vision / tools / context). */
export default function ModelPicker({
  provider,
  models,
  value,
  onChange,
  onRefresh,
  refreshing,
  lang,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pricing, setPricing] = useState<PricingFilter>("all");
  const [cap, setCap] = useState<CapFilter>("all");
  const [minContext, setMinContext] = useState(0);
  const [showFilters, setShowFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(100);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (q && !m.id.toLowerCase().includes(q) && !m.name.toLowerCase().includes(q)) return false;
      if (pricing === "free" && m.pricing !== "free") return false;
      if (pricing === "paid" && m.pricing !== "paid") return false;
      if (pricing === "unknown" && m.pricing !== "unknown") return false;
      if (cap === "reasoning" && !m.reasoning) return false;
      if (cap === "vision" && !m.attachment) return false;
      if (cap === "tools" && !m.toolCall) return false;
      if (minContext && (m.context ?? 0) < minContext) return false;
      return true;
    });
  }, [models, query, pricing, cap, minContext]);

  useEffect(() => {
    setVisibleCount(100);
  }, [query, pricing, cap, minContext, provider?.id]);

  const current = models.find((m) => m.id === value);
  const freeCount = models.filter((m) => m.pricing === "free").length;
  const paidCount = models.filter((m) => m.pricing === "paid").length;
  const unknownCount = models.filter((m) => m.pricing === "unknown" || !m.pricing).length;
  const activeFilters =
    (pricing !== "all" ? 1 : 0) + (cap !== "all" ? 1 : 0) + (minContext ? 1 : 0);

  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex max-w-[230px] min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-start transition hover:bg-slate-50"
        title={translate(lang, "models")}
      >
        {value ? (
          <Logo
            name={current?.name ?? value}
            modelId={value}
            icon={provider?.logo}
            domain={provider?.domain}
            size={22}
            rounded="rounded-md"
          />
        ) : null}
        <span className="truncate text-[14px] font-medium text-slate-900">
          {current?.name ?? value ?? translate(lang, "models")}
        </span>
        <ChevronDown size={15} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute start-0 top-[calc(100%+6px)] z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 animate-fade-in">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
            <Search size={15} className="shrink-0 text-slate-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={lang === "ar" ? "ابحث في النماذج…" : "Search models…"}
              className="w-full bg-transparent text-[14px] text-slate-900 outline-none placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`relative rounded-lg p-1.5 transition ${
                showFilters || activeFilters ? "bg-slate-900 text-white" : "text-slate-400 hover:bg-slate-100"
              }`}
              title="فلاتر"
            >
              <Filter size={14} />
              {activeFilters > 0 && !showFilters && (
                <span className="absolute -end-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold text-white">
                  {activeFilters}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              title={translate(lang, "refreshModels")}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
            >
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>

          {showFilters && (
            <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 px-3 py-2.5">
              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-slate-500">
                  {lang === "ar" ? "التسعير" : "Pricing"}
                </p>
                <div className="grid grid-cols-4 gap-1">
                  {(["all", "free", "paid", "unknown"] as PricingFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPricing(f)}
                      className={`flex-1 rounded-lg px-2 py-1 text-[12px] font-medium transition ${
                        pricing === f ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {f === "all"
                        ? lang === "ar" ? "الكل" : "All"
                        : f === "free"
                        ? `${lang === "ar" ? "مجاني" : "Free"}${freeCount ? ` (${freeCount})` : ""}`
                        : f === "paid" ? `${lang === "ar" ? "مدفوع" : "Paid"} (${paidCount})`
                        : `${lang === "ar" ? "غير معروف" : "Unknown"} (${unknownCount})`}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-slate-500">
                  {lang === "ar" ? "القدرات" : "Capabilities"}
                </p>
                <div className="flex flex-wrap gap-1">
                  {(["all", "reasoning", "vision", "tools"] as CapFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCap(f)}
                      className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${
                        cap === f ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {f === "all"
                        ? lang === "ar" ? "الكل" : "All"
                        : f === "reasoning"
                        ? lang === "ar" ? "تفكير" : "Reasoning"
                        : f === "vision"
                        ? lang === "ar" ? "رؤية" : "Vision"
                        : lang === "ar" ? "أدوات" : "Tools"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-[11.5px] font-semibold text-slate-500">
                  {lang === "ar" ? "أدنى سياق" : "Min context"} ·{" "}
                  <span className="font-mono text-slate-700">
                    {minContext >= 1000000
                      ? `${(minContext / 1000000).toFixed(1)}M`
                      : minContext
                      ? `${Math.round(minContext / 1000)}K`
                      : "—"}
                  </span>
                </p>
                <input
                  type="range"
                  min={0}
                  max={1000000}
                  step={32000}
                  value={minContext}
                  onChange={(e) => setMinContext(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          )}

          <div
            className="max-h-[min(62vh,520px)] overflow-y-auto p-1.5"
            onScroll={(event) => {
              const el = event.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 140) {
                setVisibleCount((n) => Math.min(filtered.length, n + 100));
              }
            }}
          >
            {filtered.length === 0 && (
              <p className="px-3 py-6 text-center text-[13px] text-slate-500">
                {models.length === 0
                  ? lang === "ar"
                    ? "لا توجد نماذج — حدّث القائمة أو تحقق من المفتاح."
                    : "No models — refresh or check the key."
                  : lang === "ar"
                  ? "لا نتائج مطابقة للفلاتر."
                  : "No models match these filters."}
              </p>
            )}
            {filtered.slice(0, visibleCount).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChange(m.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-start transition ${
                  value === m.id ? "bg-slate-100" : "hover:bg-slate-50"
                }`}
              >
                <Logo
                  name={m.name}
                  modelId={m.id}
                  icon={provider?.logo}
                  domain={provider?.domain}
                  size={24}
                  rounded="rounded-md"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13.5px] font-medium text-slate-900">{m.name}</span>
                    {m.pricing === "free" && (
                      <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-px text-[10px] font-semibold text-emerald-700">
                        {lang === "ar" ? "مجاني" : "FREE"}
                      </span>
                    )}
                    {m.pricing === "paid" && (
                      <span className="shrink-0 rounded bg-amber-50 px-1.5 py-px text-[10px] font-semibold text-amber-800">
                        {lang === "ar" ? "مدفوع" : "PAID"}
                      </span>
                    )}
                    {m.pricing === "unknown" && (
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-px text-[10px] font-semibold text-slate-500">
                        {lang === "ar" ? "سعر غير محدد" : "PRICE UNKNOWN"}
                      </span>
                    )}
                    {m.paused && (
                      <span className="shrink-0 rounded bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-800">
                        {translate(lang, "paused")}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="truncate font-mono">{m.id}</span>
                    {m.context ? (
                      <span className="shrink-0">
                        {m.context >= 1000000
                          ? `${(m.context / 1000000).toFixed(1)}M`
                          : `${Math.round(m.context / 1000)}K`}
                      </span>
                    ) : null}
                    {m.pricing === "paid" && m.inputCost != null && m.outputCost != null ? (
                      <span className="shrink-0 font-mono">${m.inputCost.toFixed(3)} / ${m.outputCost.toFixed(3)} · 1M</span>
                    ) : null}
                  </span>
                </span>
                {value === m.id && <Check size={15} className="shrink-0 text-slate-900" />}
              </button>
            ))}
          </div>

          <div className="border-t border-slate-100 px-3 py-1.5 text-[11.5px] text-slate-500">
            {Math.min(visibleCount, filtered.length).toLocaleString()} / {filtered.length.toLocaleString()} {lang === "ar" ? "من" : "of"} {models.length.toLocaleString()} {lang === "ar" ? "نموذج" : "models"}
            {provider ? ` · ${provider.name}` : ""}
          </div>
        </div>
      )}
    </div>
  );
}
