"use client";

import {
  Boxes,
  Compass,
  MessageSquare,
  Pencil,
  Plus,
  Settings,
  Trash2,
} from "lucide-react";
import { translate, type Lang } from "@/lib/i18n";
import type { ConversationSummary } from "@/lib/client-types";

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onOpenProviders: () => void;
  onOpenCatalog: () => void;
  onOpenSettings: () => void;
  lang: Lang;
  providerCount: number;
  collapsed: boolean;
}

function groupConversations(list: ConversationSummary[]) {
  const now = Date.now();
  const groups: { label: string; items: ConversationSummary[] }[] = [
    { label: "today", items: [] },
    { label: "week", items: [] },
    { label: "older", items: [] },
  ];
  for (const c of list) {
    const age = now - new Date(c.updatedAt).getTime();
    if (age < 86_400_000) groups[0].items.push(c);
    else if (age < 7 * 86_400_000) groups[1].items.push(c);
    else groups[2].items.push(c);
  }
  return groups;
}

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  onRename,
  onOpenProviders,
  onOpenCatalog,
  onOpenSettings,
  lang,
  providerCount,
  collapsed,
}: SidebarProps) {
  if (collapsed) return null;

  const groups = groupConversations(conversations);
  const labels: Record<string, string> =
    lang === "ar"
      ? { today: "اليوم", week: "آخر 7 أيام", older: "أقدم" }
      : { today: "Today", week: "Last 7 days", older: "Older" };

  return (
    <aside className="flex h-full w-[272px] shrink-0 flex-col border-e border-slate-200 bg-[#f9fafb]">
      <div className="p-3">
        <button
          type="button"
          onClick={onNew}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-[14px] font-medium text-white transition hover:bg-slate-800"
        >
          <Plus size={16} />
          {translate(lang, "newChat")}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-4">
        {conversations.length === 0 && (
          <p className="px-3 py-8 text-center text-[13px] text-slate-400">
            {lang === "ar" ? "لا توجد محادثات بعد" : "No chats yet"}
          </p>
        )}
        {groups.map((group) =>
          group.items.length ? (
            <div key={group.label} className="mb-3">
              <p className="px-2.5 pb-1 pt-2 text-[11.5px] font-semibold text-slate-400">
                {labels[group.label]}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((c) => (
                  <li key={c.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-[14px] transition ${
                        activeId === c.id
                          ? "bg-slate-200/80 font-medium text-slate-900"
                          : "text-slate-700 hover:bg-slate-200/50"
                      }`}
                    >
                      <MessageSquare size={14} className="shrink-0 text-slate-400" />
                      <span className="truncate">{c.title}</span>
                    </button>
                    <div className="absolute end-1.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-lg bg-white p-0.5 shadow-sm ring-1 ring-slate-200 group-hover:flex">
                      <button
                        type="button"
                        onClick={() => {
                          const next = window.prompt(
                            lang === "ar" ? "اسم المحادثة" : "Chat title",
                            c.title,
                          );
                          if (next?.trim()) onRename(c.id, next.trim());
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(c.id)}
                        className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
      </nav>

      <div className="space-y-1 border-t border-slate-200 p-2.5">
        <button
          type="button"
          onClick={onOpenProviders}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] font-medium text-slate-700 transition hover:bg-slate-200/60"
        >
          <Boxes size={16} className="text-slate-500" />
          <span>{translate(lang, "providers")}</span>
        </button>
        <button
          type="button"
          onClick={onOpenCatalog}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] font-medium text-slate-700 transition hover:bg-slate-200/60"
        >
          <Compass size={16} className="text-slate-500" />
          <span className="flex-1 text-start">{translate(lang, "catalog")}</span>
          {providerCount > 0 && (
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
              {providerCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] font-medium text-slate-700 transition hover:bg-slate-200/60"
        >
          <Settings size={16} className="text-slate-500" />
          <span>{translate(lang, "settings")}</span>
        </button>
      </div>
    </aside>
  );
}
