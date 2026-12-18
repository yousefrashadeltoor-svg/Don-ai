"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import Logo from "./Logo";
import type { ProviderLite } from "@/lib/client-types";
import { translate, type Lang } from "@/lib/i18n";

interface ProviderPickerProps {
  providers: ProviderLite[];
  value: string;
  onChange: (providerId: string) => void;
  onAddProvider: () => void;
  lang: Lang;
}

/**
 * Clean Provider Picker showing ONLY configured/added providers:
 * Official logo + provider name + masked API key name.
 */
export default function ProviderPicker({
  providers,
  value,
  onChange,
  onAddProvider,
  lang,
}: ProviderPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const current = providers.find((p) => p.id === value) ?? null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex max-w-[200px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-start transition hover:bg-slate-50"
        title={translate(lang, "selectProvider")}
      >
        {current ? (
          <Logo name={current.name} icon={current.logo} domain={current.domain} size={22} rounded="rounded-md" />
        ) : null}
        <span className="truncate text-[14px] font-medium text-slate-900">
          {current?.name ?? translate(lang, "selectProvider")}
        </span>
        <ChevronDown size={15} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute start-0 top-[calc(100%+6px)] z-50 w-[min(290px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 animate-fade-in">
          <div className="max-h-[320px] overflow-y-auto">
            {providers.length === 0 && (
              <p className="px-3 py-4 text-center text-[13.5px] text-slate-500">
                {lang === "ar" ? "أضف مزودًا للبدء" : "Add a provider to begin"}
              </p>
            )}
            {providers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onChange(p.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start transition ${
                  p.id === value ? "bg-slate-100" : "hover:bg-slate-50"
                }`}
              >
                <Logo name={p.name} icon={p.logo} domain={p.domain} size={26} rounded="rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-slate-900">
                    {p.name}
                  </span>
                  <span className="block truncate font-mono text-[11.5px] text-slate-500" dir="ltr">
                    {p.hasApiKey ? (lang === "ar" ? "المفتاح محفوظ" : "key saved") : lang === "ar" ? "بدون مفتاح" : "no key"}
                  </span>
                </span>
                {p.id === value && <Check size={15} className="shrink-0 text-slate-900" />}
              </button>
            ))}
          </div>

          <div className="mt-1 border-t border-slate-100 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddProvider();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[13.5px] font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <Plus size={15} />
              {translate(lang, "addProvider")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
