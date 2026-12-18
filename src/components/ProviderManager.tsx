"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import Logo from "./Logo";
import { SEED_PROVIDERS, findSeedForProvider, type SeedProvider } from "@/lib/registry";
import type { CatalogProviderLite, ProviderLite } from "@/lib/client-types";
import { translate, type Lang } from "@/lib/i18n";

interface ProviderManagerProps {
  lang: Lang;
  providers: ProviderLite[];
  initialPresetId?: string | null;
  initialCatalog?: CatalogProviderLite | null;
  onClose: () => void;
  onChanged: () => void;
  onUse: (id: string) => void;
}

const API_TYPES = [
  { value: "openai-chat", label: "OpenAI Compatible (Chat Completions)" },
  { value: "openai-responses", label: "OpenAI Responses (Codex / Jarvis)" },
  { value: "anthropic", label: "Anthropic Messages" },
  { value: "gemini", label: "Google Gemini" },
];

const STATUS_LABEL: Record<string, { ar: string; en: string; cls: string }> = {
  ok: { ar: "متصل", en: "Connected", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ok_no_list: { ar: "متصل (يدوي)", en: "Connected", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  invalid_key: { ar: "مفتاح غير صالح", en: "Invalid key", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  rate_limited: { ar: "محدود مؤقتًا", en: "Rate limited", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  server_busy: { ar: "خادم مشغول", en: "Busy", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  network_error: { ar: "خطأ شبكة", en: "Network error", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  unknown: { ar: "جاهز", en: "Ready", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export default function ProviderManager({
  lang,
  providers,
  initialPresetId,
  initialCatalog,
  onClose,
  onChanged,
  onUse,
}: ProviderManagerProps) {
  const seedPreset = initialPresetId
    ? SEED_PROVIDERS.find((s) => s.id === initialPresetId) ?? null
    : null;

  /** Catalog entries that are not curated presets still get a tailored one-key form. */
  const catalogPreset: SeedProvider | null = useMemo(() => {
    if (!initialCatalog || seedPreset) return null;
    return {
      id: initialCatalog.id,
      name: initialCatalog.name,
      baseUrl: initialCatalog.baseUrl ?? "",
      apiType: (initialCatalog.apiType as SeedProvider["apiType"]) ?? "openai-chat",
      env: initialCatalog.env ?? [],
      domain: initialCatalog.domain ?? "",
      doc: initialCatalog.doc,
      keyUrl: initialCatalog.keyUrl,
      group: initialCatalog.group ?? "Other",
      verified: initialCatalog.verified,
      setupNoteAr: `مصدر البيانات: ${initialCatalog.source}. أضف مفتاح API الخاص بك وسيتم جلب النماذج تلقائيًا.`,
      setupNoteEn: `Source: ${initialCatalog.source}. Add your API key and models are fetched automatically.`,
      setupFields: [
        {
          key: "apiKey",
          labelAr: "مفتاح API",
          labelEn: "API Key",
          placeholder: (initialCatalog.env?.[0] ?? "API_KEY") + "=...",
          required: true,
          secret: true,
        },
      ],
    };
  }, [initialCatalog, seedPreset]);

  const initialPreset = seedPreset ?? catalogPreset;

  const [tab, setTab] = useState<"mine" | "add">(initialPreset || providers.length === 0 ? "add" : "mine");
  const [selectedPreset, setSelectedPreset] = useState<SeedProvider | null>(initialPreset);
  const [isCustom, setIsCustom] = useState(false);
  const [editing, setEditing] = useState<ProviderLite | null>(null);

  const [name, setName] = useState(initialPreset?.name ?? "");
  const [baseUrl, setBaseUrl] = useState(initialPreset?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [apiType, setApiType] = useState<string>(initialPreset?.apiType ?? "openai-chat");
  const [extraConfig, setExtraConfig] = useState<Record<string, string>>({});
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, { status: string; message: string }>>({});
  const [error, setError] = useState("");

  const pickPreset = (preset: SeedProvider & { baseUrl?: string }) => {
    setEditing(null);
    setIsCustom(false);
    setSelectedPreset(preset);
    setName(preset.name);
    setBaseUrl(preset.baseUrl);
    setApiType(preset.apiType);
    setApiKey("");
    setExtraConfig({});
    setError("");
  };

  const startCustom = () => {
    setEditing(null);
    setSelectedPreset(null);
    setIsCustom(true);
    setName("");
    setBaseUrl("");
    setApiType("openai-chat");
    setApiKey("");
    setExtraConfig({});
    setError("");
  };

  const startEdit = (p: ProviderLite) => {
    const matched = findSeedForProvider(p) ?? null;
    setEditing(p);
    setSelectedPreset(matched);
    setIsCustom(!matched);
    setName(p.name);
    setBaseUrl(p.baseUrl);
    // Secret values are never returned to the browser. Leave blank to retain the stored key.
    setApiKey("");
    setApiType(p.apiType);
    setExtraConfig(p.extraConfig ?? {});
    setError("");
    setTab("add");
  };

  const saveAndTest = async () => {
    const targetName = (name || selectedPreset?.name || "").trim();
    const targetUrl = (baseUrl || selectedPreset?.baseUrl || "").trim();
    if (!targetName || (!targetUrl && !extraConfig.accountId)) {
      setError(lang === "ar" ? "أكمل الحقول المطلوبة أولاً" : "Please fill required fields");
      return;
    }
    if (!editing && !selectedPreset?.apiKeyOptional && !apiKey.trim() && !isCustom) {
      setError(lang === "ar" ? "أدخل مفتاح API" : "Enter your API key");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const saveRes = await fetch("/api/providers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: editing?.id,
          presetId: selectedPreset?.id,
          name: targetName,
          baseUrl: targetUrl,
          apiKey: apiKey.trim() || undefined,
          apiType,
          extraConfig,
          logo: editing?.logo ?? selectedPreset?.icon ?? null,
          domain: editing?.domain ?? selectedPreset?.domain ?? null,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok || !saveData.provider) {
        setError(saveData.error ?? "تعذّر الحفظ");
        return;
      }

      const saved = saveData.provider as ProviderLite;
      // Immediately test & fetch live models so it's 100% ready in one click!
      const testRes = await fetch("/api/providers/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: saved.id }),
      });
      const testData = await testRes.json();
      setFeedback((prev) => ({
        ...prev,
        [saved.id]: { status: testData.status, message: testData.message },
      }));

      onChanged();
      setTab("mine");
      setEditing(null);
      setSelectedPreset(null);
      setIsCustom(false);
    } catch {
      setError(lang === "ar" ? "تعذّر الاتصال بالخادم" : "Connection error");
    } finally {
      setBusy(false);
    }
  };

  const testProvider = async (p: ProviderLite) => {
    setTesting(p.id);
    try {
      const res = await fetch("/api/providers/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: p.id }),
      });
      const data = await res.json();
      setFeedback((prev) => ({
        ...prev,
        [p.id]: { status: data.status, message: data.message },
      }));
      onChanged();
    } catch {
      setFeedback((prev) => ({
        ...prev,
        [p.id]: { status: "network_error", message: "تعذّر الاتصال بالخادم" },
      }));
    } finally {
      setTesting(null);
    }
  };

  const remove = async (id: string) => {
    await fetch(`/api/providers?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    onChanged();
  };

  const fields = selectedPreset?.setupFields ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <KeyRound size={18} className="text-slate-700" />
          <h2 className="text-[17px] font-semibold text-slate-900">
            {translate(lang, "providers")}
          </h2>

          <div className="ms-4 flex items-center rounded-xl bg-slate-100 p-1 text-[13px] font-medium">
            <button
              type="button"
              onClick={() => setTab("mine")}
              className={`rounded-lg px-3 py-1 transition ${
                tab === "mine" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {lang === "ar" ? `المضافون (${providers.length})` : `Added (${providers.length})`}
            </button>
            <button
              type="button"
              onClick={() => setTab("add")}
              className={`rounded-lg px-3 py-1 transition ${
                tab === "add" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              + {translate(lang, "addProvider")}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="ms-auto rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "mine" && (
            <div className="space-y-3">
              {providers.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <p className="text-[15px] text-slate-600">
                    {lang === "ar"
                      ? "لم تضف أي مزود بعد. اختر مزودًا وأضف مفتاح API خلال ثوانٍ."
                      : "No providers added yet. Pick a provider and paste your API key."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("add")}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[14px] font-medium text-white hover:bg-slate-800"
                  >
                    <Plus size={15} />
                    {translate(lang, "addProvider")}
                  </button>
                </div>
              )}

              {providers.map((p) => {
                const fb = feedback[p.id];
                const statusKey = fb?.status ?? p.status ?? "unknown";
                const st = STATUS_LABEL[statusKey] ?? STATUS_LABEL.unknown;
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300"
                  >
                    <div className="flex items-center gap-3">
                      <Logo name={p.name} icon={p.logo} domain={p.domain} size={38} rounded="rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-slate-900">{p.name}</span>
                          <span className={`rounded-full border px-2 py-0.5 text-[11.5px] font-medium ${st.cls}`}>
                            {lang === "ar" ? st.ar : st.en}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[12px] text-slate-500" dir="ltr">
                          {p.hasApiKey ? (lang === "ar" ? "المفتاح محفوظ" : "key saved") : lang === "ar" ? "بدون مفتاح" : "no key"}
                          {p.liveModels?.length ? ` · ${p.liveModels.length} models` : ""}
                        </p>
                        {(fb?.message || p.statusMessage) && (
                          <p className="mt-1 text-[12.5px] text-slate-600">
                            {fb?.message ?? p.statusMessage}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void testProvider(p)}
                          title={translate(lang, "test")}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        >
                          {testing === p.id ? <Loader2 size={15} className="animate-spin" /> : <Zap size={15} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(p)}
                          title={translate(lang, "edit")}
                          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(p.id)}
                          title={translate(lang, "delete")}
                          className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUse(p.id)}
                          className="rounded-xl bg-slate-900 px-3 py-2 text-[13px] font-medium text-white hover:bg-slate-700"
                        >
                          {translate(lang, "use")}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "add" && (
            <div className="space-y-5">
              {/* Step 1: Pick a provider card if not editing */}
              {!editing && !selectedPreset && !isCustom && (
                <div>
                  <p className="mb-3 text-[14px] font-medium text-slate-700">
                    {lang === "ar"
                      ? "اختر المزود — سيظهر لك فقط ما يحتاجه:"
                      : "Pick a provider — you'll only see the exact fields it needs:"}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {SEED_PROVIDERS.slice(0, 18).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => pickPreset(preset)}
                        className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 text-start transition hover:border-slate-400 hover:bg-slate-50"
                      >
                        <Logo name={preset.name} icon={preset.icon} domain={preset.domain} size={30} />
                        <span className="truncate text-[14px] font-medium text-slate-900">
                          {preset.name}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={startCustom}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3 text-[14px] font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-100"
                    >
                      <Plus size={16} />
                      {lang === "ar" ? "مزود مخصص (أي API)" : "Custom OpenAI API"}
                    </button>
                  </div>
                </div>
              )}

              {/* Step 2: Tailored Schema-Driven Form */}
              {(selectedPreset || isCustom || editing) && (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/50 p-5">
                  <div className="flex items-center gap-3">
                    {selectedPreset && (
                      <Logo
                        name={selectedPreset.name}
                        icon={selectedPreset.icon}
                        domain={selectedPreset.domain}
                        size={38}
                        rounded="rounded-xl"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[16px] font-semibold text-slate-900">
                        {editing ? `${translate(lang, "edit")} ${editing.name}` : selectedPreset?.name ?? (lang === "ar" ? "مزود مخصص" : "Custom Provider")}
                      </h3>
                      {(selectedPreset?.setupNoteAr || selectedPreset?.setupNoteEn) && (
                        <p className="mt-0.5 text-[13px] text-slate-600">
                          {lang === "ar" ? selectedPreset.setupNoteAr : selectedPreset.setupNoteEn}
                        </p>
                      )}
                    </div>
                    {selectedPreset?.keyUrl && (
                      <a
                        href={selectedPreset.keyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink size={13} />
                        {lang === "ar" ? "جلب المفتاح" : "Get key"}
                      </a>
                    )}
                    {!editing && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPreset(null);
                          setIsCustom(false);
                        }}
                        className="text-[13px] text-slate-500 hover:text-slate-900"
                      >
                        {lang === "ar" ? "تغيير" : "Change"}
                      </button>
                    )}
                  </div>

                  {/* Endpoint input when this provider has no documented base URL */}
                  {!isCustom && !selectedPreset?.baseUrl && (
                    <label className="block">
                      <span className="mb-1.5 block text-[13.5px] font-medium text-slate-800">
                        {translate(lang, "baseUrl")} <span className="text-rose-500">*</span>
                      </span>
                      <input
                        dir="ltr"
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder="https://api.provider.com/v1"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14.5px] text-slate-900 outline-none focus:border-slate-900"
                      />
                      <span className="mt-1 block text-[12px] text-slate-500">
                        {lang === "ar"
                          ? "هذا المزود موثّق لكن رابطه غير مثبّت — الصق رابط API من لوحة تحكم المزود."
                          : "Documented provider without a fixed endpoint — paste the API URL from its dashboard."}
                      </span>
                    </label>
                  )}

                  {/* Render ONLY the exact fields required by this provider! */}
                  {!isCustom && fields.length > 0 ? (
                    <div className="space-y-3.5">
                      {fields.map((field) => {
                        const val =
                          field.key === "apiKey"
                            ? apiKey
                            : field.key === "baseUrl"
                            ? baseUrl
                            : extraConfig[field.key] ?? "";
                        const setVal = (next: string) => {
                          if (field.key === "apiKey") setApiKey(next);
                          else if (field.key === "baseUrl") setBaseUrl(next);
                          else setExtraConfig((prev) => ({ ...prev, [field.key]: next }));
                        };
                        return (
                          <label key={field.key} className="block">
                            <span className="mb-1.5 block text-[13.5px] font-medium text-slate-800">
                              {lang === "ar" ? field.labelAr : field.labelEn}
                              {field.required && <span className="ms-1 text-rose-500">*</span>}
                            </span>
                            <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-slate-900">
                              <input
                                type={field.secret && !showKey ? "password" : "text"}
                                dir="ltr"
                                value={val}
                                onChange={(e) => setVal(e.target.value)}
                                placeholder={field.key === "apiKey" && editing?.hasApiKey ? (lang === "ar" ? "اتركه فارغًا للاحتفاظ بالمفتاح المحفوظ" : "Leave blank to keep the saved key") : field.placeholder}
                                className="w-full bg-transparent py-2.5 text-[14.5px] text-slate-900 outline-none placeholder:text-slate-400"
                              />
                              {field.secret && (
                                <button
                                  type="button"
                                  onClick={() => setShowKey((v) => !v)}
                                  className="p-1 text-slate-400 hover:text-slate-700"
                                >
                                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                              )}
                            </div>
                            {(field.helpAr || field.helpEn) && (
                              <span className="mt-1 block text-[12px] text-slate-500">
                                {lang === "ar" ? field.helpAr : field.helpEn}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    /* Custom / generic provider fields */
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-1.5 block text-[13.5px] font-medium text-slate-800">
                          {translate(lang, "providerName")} *
                        </span>
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="My Provider"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14.5px] text-slate-900 outline-none focus:border-slate-900"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-[13.5px] font-medium text-slate-800">
                          {translate(lang, "apiType")}
                        </span>
                        <select
                          value={apiType}
                          onChange={(e) => setApiType(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14px] text-slate-900 outline-none focus:border-slate-900"
                        >
                          {API_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="mb-1.5 block text-[13.5px] font-medium text-slate-800">
                          {translate(lang, "baseUrl")} *
                        </span>
                        <input
                          dir="ltr"
                          value={baseUrl}
                          onChange={(e) => setBaseUrl(e.target.value)}
                          placeholder="https://api.example.com/v1"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[14.5px] text-slate-900 outline-none focus:border-slate-900"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="mb-1.5 block text-[13.5px] font-medium text-slate-800">
                          {translate(lang, "apiKey")}
                        </span>
                        <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-slate-900">
                          <input
                            dir="ltr"
                            type={showKey ? "text" : "password"}
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder={editing?.hasApiKey ? (lang === "ar" ? "اتركه فارغًا للاحتفاظ بالمفتاح المحفوظ" : "Leave blank to keep the saved key") : "sk-..."}
                            className="w-full bg-transparent py-2.5 text-[14.5px] text-slate-900 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowKey((v) => !v)}
                            className="p-1 text-slate-400 hover:text-slate-700"
                          >
                            {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </label>
                    </div>
                  )}

                  {error && (
                    <p className="flex items-center gap-1.5 text-[13.5px] text-rose-600">
                      <AlertCircle size={15} />
                      {error}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void saveAndTest()}
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-[14px] font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
                    >
                      {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                      {lang === "ar" ? "حفظ واختبار وجلب النماذج" : "Save, test & fetch models"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(null);
                        setSelectedPreset(null);
                        setIsCustom(false);
                        setTab("mine");
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[14px] text-slate-600 hover:bg-slate-50"
                    >
                      {translate(lang, "cancel")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
