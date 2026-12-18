"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";
import { LEVEL_LABELS, translate, type Lang } from "@/lib/i18n";

interface SettingsValues {
  systemPrompt: string;
  temperature: number;
  thinkingLevel: string;
  tokenSaver: boolean;
}

interface SettingsPanelProps {
  lang: Lang;
  values: SettingsValues;
  onSave: (values: Partial<SettingsValues>) => void;
  onClose: () => void;
}

export default function SettingsPanel({
  lang,
  values,
  onSave,
  onClose,
}: SettingsPanelProps) {
  const [systemPrompt, setSystemPrompt] = useState(values.systemPrompt);
  const [temperature, setTemperature] = useState(values.temperature);
  const [thinkingLevel, setThinkingLevel] = useState(values.thinkingLevel);
  const [tokenSaver, setTokenSaver] = useState(values.tokenSaver);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <h2 className="text-[17px] font-semibold text-slate-900">
            {translate(lang, "settings")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="ms-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-slate-800">
              {translate(lang, "systemPrompt")}
            </span>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={4}
              placeholder={
                lang === "ar"
                  ? "تعليمات إضافية اختيارية للنموذج…"
                  : "Optional instructions for the model…"
              }
              className="w-full resize-none rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-[14.5px] leading-6 text-slate-900 outline-none focus:border-slate-900"
            />
          </label>

          <div>
            <div className="mb-2 flex items-center justify-between text-[14px] font-medium text-slate-800">
              <span>{translate(lang, "temperature")}</span>
              <span className="font-mono text-[13px] text-slate-500">
                {temperature.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <span className="mb-2 block text-[14px] font-medium text-slate-800">
              {translate(lang, "thinking")}
            </span>
            <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1">
              {(["none", "low", "medium", "high", "max"] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setThinkingLevel(level)}
                  className={`rounded-lg py-1.5 text-[12.5px] font-medium transition ${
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

          <button
            type="button"
            onClick={() => setTokenSaver((v) => !v)}
            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-[14px] font-medium transition ${
              tokenSaver
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>{translate(lang, "tokenSaver")}</span>
            <span className="text-[12px] opacity-80">
              {tokenSaver ? (lang === "ar" ? "مفعّل" : "ON") : lang === "ar" ? "متوقف" : "OFF"}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-200 px-5 py-3.5">
          <button
            type="button"
            onClick={() =>
              onSave({ systemPrompt, temperature, thinkingLevel, tokenSaver })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[14px] font-medium text-white hover:bg-slate-700"
          >
            <Save size={15} />
            {translate(lang, "save")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-[14px] text-slate-600 hover:bg-slate-50"
          >
            {translate(lang, "cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
