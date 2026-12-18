import { NextResponse } from "next/server";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import {
  conversations as conversationsTable,
  messages as messagesTable,
} from "@/db/schema";
import { ensureSchema, getProvider, recordToolRun, uid } from "@/lib/store";
import { streamUpstream, UpstreamApiError } from "@/lib/upstream";
import { executeTool, toolsFor } from "@/lib/tools";
import { optimizeContext } from "@/lib/token-saver";
import type {
  ActivityItem,
  AttachmentItem,
  ChatMessage,
  CitationItem,
  PlanStep,
  ToolCall,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_TOOL_ROUNDS = 24;
const CONTINUE_ROUNDS = 4;

interface ChatPayload {
  conversationId?: string;
  providerId: string;
  model: string;
  messages?: ChatMessage[];
  attachments?: AttachmentItem[];
  system?: string;
  temperature?: number;
  maxTokens?: number;
  thinkingLevel?: string;
  webSearch?: boolean;
  deepResearch?: boolean;
  terminal?: boolean;
  codeMode?: boolean;
  tokenSaver?: boolean;
  nativeSearch?: boolean;
  persistUserMessage?: boolean;
  /** Resume an interrupted answer instead of restarting the task. */
  continueFrom?: { messageId?: string; partial: string; reason?: string };
  /** Auto-continue until the plan/task is finished. */
  finishTask?: boolean;
}

function sseEvent(payload: Record<string, unknown>): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

function activityForTool(
  id: string,
  name: string,
  args: Record<string, unknown>,
  status: "running" | "done" | "error",
  durationMs?: number,
  meta?: Record<string, unknown>,
): ActivityItem {
  let type: ActivityItem["type"] = "status";
  let label = name;
  let detail = "";

  if (name === "update_plan") {
    type = "status";
    label = "تحديث قائمة الخطوات";
  } else if (name === "web_search") {
    type = "search";
    const q = String(args.query ?? "");
    label = status === "running" ? `يبحث في الويب عن «${q}»` : `بحث في الويب: «${q}»`;
    detail = meta?.count != null ? `${meta.count} مصادر` : "";
  } else if (name === "deep_research") {
    type = "search";
    const t = String(args.topic ?? "");
    label = status === "running" ? `بحث عميق عن «${t}»` : `بحث عميق: «${t}»`;
    detail = meta?.count != null ? `${meta.count} مواقع` : "";
  } else if (name === "fetch_url") {
    type = "fetch";
    label = status === "running" ? "يتصفح صفحة ويب…" : "تصفّح صفحة ويب";
    detail = String(args.url ?? "");
  } else if (name === "download_file") {
    type = "download";
    label = status === "running" ? "يحمّل ملفًا من الإنترنت…" : "تم تحميل ملف";
    detail = String(meta?.path ?? args.path ?? args.url ?? "");
  } else if (name === "run_terminal") {
    type = "terminal";
    label = status === "running" ? "ينفّذ أمرًا في الطرفية…" : "نفّذ أمرًا في الطرفية";
    detail = String(args.command ?? "").slice(0, 90);
  } else if (name === "run_code") {
    type = "terminal";
    label = status === "running" ? `يشغّل كود ${String(args.language ?? "")}…` : `شغّل كود ${String(args.language ?? "")}`;
  } else if (name === "write_file") {
    type = "file";
    const p = String(args.path ?? "");
    label = status === "running" ? `يكتب الملف ${p}…` : `حفظ ${p}`;
    if (meta?.added != null) detail = `+${meta.added} -${meta.removed ?? 0}`;
  } else if (name === "edit_file") {
    type = "file";
    const p = String(args.path ?? "");
    label = status === "running" ? `يعدّل الملف ${p}…` : `عدّل ${p}`;
    if (meta?.added != null) detail = `+${meta.added} -${meta.removed ?? 0}`;
  } else if (name === "rename_file") {
    type = "file";
    label = `إعادة تسمية إلى ${String(args.to ?? "")}`;
  } else if (name === "read_file") {
    type = "file";
    label = status === "running" ? `يقرأ ${String(args.path ?? "")}…` : `قرأ ${String(args.path ?? "")}`;
  } else if (name === "list_files" || name === "search_files") {
    type = "file";
    label = status === "running" ? "يفحص ملفات المشروع…" : "فحص ملفات المشروع";
  } else if (name === "delete_file") {
    type = "file";
    label = `حذف ${String(args.path ?? "")}`;
  } else if (name === "create_folder") {
    type = "file";
    label = `إنشاء مجلد ${String(args.path ?? "")}`;
  } else if (name === "export_zip") {
    type = "file";
    label = "تصدير المشروع ZIP";
  } else if (name === "publish_file") {
    type = "download";
    label = "نشر الملف سحابيًا";
    detail = String(meta?.url ?? "");
  }

  return { id, type, label, detail, status, ts: Date.now(), durationMs, meta };
}

function defaultSystemInstructions(opts: {
  webSearch: boolean;
  deepResearch: boolean;
  terminal: boolean;
  codeMode: boolean;
  tokenSaver: boolean;
}): string {
  const parts: string[] = [
    "You are Don AI, a capable, accurate and concise assistant with real tools.",
    "Reply in the user's language (Arabic when they write Arabic) using clean Markdown.",
    "You can render rich content inline: SVG diagrams, HTML/CSS snippets, LaTeX math, tables, images, links and code. Prefer an inline ```svg or ```html block for diagrams, charts, layouts and visual comparisons instead of describing them.",
  ];
  if (opts.webSearch || opts.deepResearch) {
    parts.push("Use web_search / deep_research / fetch_url whenever current or verifiable data is needed, and cite exact URLs.");
  }
  if (opts.codeMode || opts.terminal) {
    parts.push(
      "You have a persistent Linux workspace with a Mini VS Code IDE and a real live preview at /api/preview/<path>. Web projects: put the entry file at index.html and link style.css / app.js relatively — all local assets resolve automatically. To change an existing file prefer edit_file (exact old_text→new_text or start_line/end_line splice) instead of rewriting it. Verify your work with run_terminal (ls, cat, node/python) and finish the whole task.",
    );
  }
  parts.push(
    "For any multi-step job call update_plan first, then keep working step by step, marking each step completed as you go. Do NOT stop early: continue until every step is finished and the deliverable actually exists.",
  );
  if (opts.tokenSaver) {
    parts.push("Be token-efficient: no filler, no restating the request, no apologizing — but never cut required code or detail.");
  }
  return parts.join(" ");
}

export async function POST(request: Request) {
  await ensureSchema();
  const payload = (await request.json()) as ChatPayload;

  if (!payload.providerId || !payload.model) {
    return NextResponse.json({ error: "اختر مزودًا ونموذجًا أولاً." }, { status: 400 });
  }

  const provider = await getProvider(payload.providerId);
  if (!provider) {
    return NextResponse.json({ error: "المزود غير موجود." }, { status: 404 });
  }
  const local = provider.baseUrl.includes("localhost") || provider.baseUrl.includes("127.0.0.1");
  if (!provider.apiKey?.trim() && !local && provider.baseUrl.startsWith("https://")) {
    // Many gateways require a key; local servers usually don't.
    const needsKey = !["ollama", "lmstudio", "vllm", "localai", "jan", "koboldcpp"].some((k) =>
      provider.baseUrl.includes(k),
    );
    if (needsKey) {
      return NextResponse.json(
        { error: `لا يوجد مفتاح API للمزود ${provider.name}. أضفه من صفحة المزودين.` },
        { status: 400 },
      );
    }
  }

  const conversationId = payload.conversationId ?? uid("conv");
  const continuationRecord = payload.continueFrom?.messageId
    ? (await db.select().from(messagesTable).where(sql`
        ${messagesTable.id} = ${payload.continueFrom.messageId}
        AND ${messagesTable.conversationId} = ${conversationId}
        AND ${messagesTable.role} = 'assistant'
      `).limit(1))[0] ?? null
    : null;
  if (payload.continueFrom?.messageId && !continuationRecord) {
    return NextResponse.json({ error: "رسالة الاستكمال غير موجودة في هذه المحادثة." }, { status: 404 });
  }
  const messageId = continuationRecord?.id ?? uid("msg");
  const continuationText = continuationRecord?.content ?? payload.continueFrom?.partial ?? "";
  const webSearch = Boolean(payload.webSearch);
  const deepResearch = Boolean(payload.deepResearch);
  const terminal = Boolean(payload.terminal);
  const codeMode = Boolean(payload.codeMode);
  const tokenSaver = payload.tokenSaver !== false;
  const tools = toolsFor({ webSearch, deepResearch, terminal, codeMode });

  const sysBase = payload.system?.trim() || "";
  const sysAuto = defaultSystemInstructions({ webSearch, deepResearch, terminal, codeMode, tokenSaver });
  const systemRaw = sysBase ? `${sysBase}\n\n${sysAuto}` : sysAuto;

  const incoming: ChatMessage[] = (payload.messages ?? [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .filter((m) => typeof m.content === "string")
    .map((m) => ({
      role: m.role,
      content: m.reactions?.length
        ? `${m.content}\n\n[Reactions: ${m.reactions.map((r) => `${r.emoji} (${r.by})`).join(", ")}]`
        : m.content,
      attachments: m.attachments,
      reactions: m.reactions,
    }));

  if (payload.attachments?.length && incoming.length) {
    const last = incoming[incoming.length - 1];
    if (last.role === "user") last.attachments = [...(last.attachments ?? []), ...payload.attachments];
  }

  // Resume mode: re-inject the partial answer so the model continues exactly where it stopped.
  if (payload.continueFrom) {
    incoming.push({
      role: "assistant",
      content: continuationText,
    });
    incoming.push({
      role: "user",
      content:
        "استكمل من النقطة التي توقفت عندها تمامًا — لا تُعد ما كُتب ولا تبدأ من جديد، أكمل مباشرة وأتمم المهمة كاملة." +
        (payload.continueFrom.reason ? ` (سبب التوقف: ${payload.continueFrom.reason})` : ""),
    });
  }

  const optimized = optimizeContext(systemRaw, incoming, { enabled: tokenSaver, maxTokens: 24000 });
  const history: ChatMessage[] = [...optimized.messages];
  const system = optimized.system;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(sseEvent(event)));
        } catch {
          /* client closed */
        }
      };

      const activities: ActivityItem[] = [...((continuationRecord?.activities ?? []) as ActivityItem[])];
      let plan: PlanStep[] = [...((continuationRecord?.plan ?? []) as PlanStep[])];
      const citations: CitationItem[] = [...((continuationRecord?.citations ?? []) as CitationItem[])];
      const allToolCalls: ToolCall[] = [...((continuationRecord?.toolCalls ?? []) as ToolCall[])];
      const previousUsage = continuationRecord?.usage ?? {};
      const usage = {
        prompt: previousUsage.prompt ?? 0,
        completion: previousUsage.completion ?? 0,
        total: previousUsage.total ?? 0,
        saved: (previousUsage.saved ?? 0) + optimized.savedTokensEst,
      };
      let finalText = continuationText;
      let finalReasoning = continuationRecord?.reasoning ?? "";
      let finishReason: string | undefined;
      let truncated = false;
      let userSave: Promise<unknown> = Promise.resolve();

      const pushActivity = (item: ActivityItem) => {
        const idx = activities.findIndex((a) => a.id === item.id);
        if (idx >= 0) activities[idx] = item;
        else activities.push(item);
        send({ type: "activity", activity: item });
      };

      const setPlan = (steps: PlanStep[]) => {
        plan = steps;
        send({ type: "plan", steps });
      };

      try {
        send({
          type: "start",
          model: payload.model,
          provider: provider.name,
          providerId: provider.id,
          messageId,
          conversationId,
          savedTokens: optimized.savedTokensEst,
        });
        send({
          type: "status",
          phase: "connecting",
          label: `جارٍ الاتصال بـ ${provider.name} (${payload.model})…`,
        });

        userSave = (() => {
          if (payload.persistUserMessage === false || !incoming.length) return Promise.resolve();
          const last = incoming[incoming.length - 1];
          if (last.role !== "user") return Promise.resolve();
          return db.insert(messagesTable).values({
            id: uid("msg"),
            conversationId,
            role: "user",
            content: last.content,
            reasoning: "",
            model: payload.model,
            providerId: payload.providerId,
            attachments: (last.attachments ?? []) as never,
            activities: [],
            toolCalls: [],
            citations: [],
            usage: {},
            createdAt: new Date(),
          });
        })();

        const addCitations = (items: CitationItem[]) => {
          let changed = false;
          for (const c of items) {
            if (!c.url) continue;
            const existing = citations.find((x) => x.url === c.url);
            if (!existing) {
              citations.push(c);
              changed = true;
            } else if (!existing.content && c.content) {
              existing.content = c.content;
              existing.image = existing.image ?? c.image;
              changed = true;
            }
          }
          if (changed) send({ type: "citations", items: citations });
        };

        for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
          let emittedText = false;
          let emittedThinking = false;

          const result = await streamUpstream(
            {
              provider,
              model: payload.model,
              system,
              messages: history,
              temperature: payload.temperature,
              maxTokens: payload.maxTokens ?? 8192,
              thinkingLevel: payload.thinkingLevel ?? "medium",
              tools,
              nativeSearch: payload.nativeSearch ?? false,
              signal: request.signal,
            },
            (event) => {
              if (event.type === "text") {
                if (!emittedText) {
                  emittedText = true;
                  send({ type: "status", phase: "writing", label: "يكتب الرد…" });
                }
                send({ type: "text", content: event.content });
              } else if (event.type === "reasoning") {
                if (!emittedThinking) {
                  emittedThinking = true;
                  send({ type: "status", phase: "thinking", label: "يفكّر…" });
                }
                send({ type: "reasoning", content: event.content });
              } else if (event.type === "citations") {
                addCitations(event.items);
              } else if (event.type === "retry") {
                const act: ActivityItem = {
                  id: `retry_${round}_${event.attempt}`,
                  type: "retry",
                  label: `${event.reason} — إعادة المحاولة (${event.attempt}/${event.maxAttempts})…`,
                  status: "running",
                  ts: Date.now(),
                };
                pushActivity(act);
                send({ type: "status", phase: "retrying", label: act.label });
              }
            },
          );

          finalText += result.text;
          finalReasoning += result.reasoning;
          finishReason = result.finishReason ?? finishReason;
          if (result.usage.prompt) usage.prompt += result.usage.prompt;
          if (result.usage.completion) usage.completion += result.usage.completion;
          if (result.usage.total) usage.total += result.usage.total;
          if (result.citations.length) addCitations(result.citations);

          const hitLength = finishReason === "length";
          if (hitLength) truncated = true;

          if (!result.toolCalls.length) {
            // Auto-continue when the answer was cut off or the plan is unfinished.
            const planOpen = plan.some((s) => s.status !== "done");
            const wantsContinue =
              payload.finishTask !== false && (hitLength || (plan.length > 0 && planOpen));
            if (wantsContinue && round < MAX_TOOL_ROUNDS) {
              history.push({ role: "assistant", content: result.text });
              history.push({
                role: "user",
                content: hitLength
                  ? "توقفت في منتصف المخرجات. استكمل من نفس النقطة تمامًا دون تكرار ما سبق، وأكمل حتى النهاية."
                  : "أكمل الخطوات المتبقية في خطة العمل حتى إتمام المهمة بالكامل، وحدّث حالة كل خطوة.",
              });
              send({
                type: "status",
                phase: "continuing",
                label: hitLength ? "استكمال المخرجات المقطوعة…" : "إكمال الخطوات المتبقية…",
              });
              continue;
            }
            break;
          }

          history.push({ role: "assistant", content: result.text, toolCalls: result.toolCalls });

          for (const call of result.toolCalls) {
            const actRunning = activityForTool(call.id, call.name, call.args, "running");
            pushActivity(actRunning);
            send({ type: "status", phase: "tool", label: actRunning.label });
            send({ type: "tool", id: call.id, name: call.name, args: call.args, status: "running" });

            const execution = await executeTool(call.name, call.args, {
              conversationId,
              messageId,
              tokenSaver,
              getPlan: () => plan,
              setPlan,
              reactToLatestUser: async (emoji) => {
                const allowed = new Set(["👍", "👎", "❤️", "🎉", "🤔", "👀"]);
                if (!allowed.has(emoji)) return null;
                await userSave.catch(() => undefined);
                const latest = await db.select({ id: messagesTable.id, reactions: messagesTable.reactions })
                  .from(messagesTable)
                  .where(sql`${messagesTable.conversationId} = ${conversationId} AND ${messagesTable.role} = 'user'`)
                  .orderBy(sql`${messagesTable.createdAt} desc, ${messagesTable.id} desc`)
                  .limit(1);
                if (!latest.length) return null;
                const reactions = ((latest[0].reactions ?? []) as { emoji: string; by: "user" | "assistant"; at: number }[]).slice();
                const index = reactions.findIndex((r) => r.emoji === emoji && r.by === "assistant");
                if (index >= 0) reactions.splice(index, 1);
                else reactions.push({ emoji, by: "assistant", at: Date.now() });
                await db.update(messagesTable).set({ reactions: reactions as never }).where(sql`${messagesTable.id} = ${latest[0].id} AND ${messagesTable.conversationId} = ${conversationId}`);
                return { messageId: latest[0].id, reactions };
              },
            });

            if (execution.citations?.length) addCitations(execution.citations);

            const actDone = activityForTool(
              call.id,
              call.name,
              call.args,
              execution.ok ? "done" : "error",
              execution.durationMs,
              execution.meta,
            );
            pushActivity(actDone);

            const finished: ToolCall = {
              ...call,
              status: execution.ok ? "done" : "error",
              result: execution.output,
              error: execution.error,
              durationMs: execution.durationMs,
              meta: execution.meta,
            };
            allToolCalls.push(finished);
            send({
              type: "tool",
              id: call.id,
              name: call.name,
              args: call.args,
              status: finished.status,
              result: execution.output,
              error: execution.error,
              durationMs: execution.durationMs,
              meta: execution.meta,
            });

            void recordToolRun({
              messageId,
              conversationId,
              name: call.name,
              args: call.args,
              result: execution.output,
              error: execution.error,
              durationMs: execution.durationMs,
            });

            history.push({
              role: "tool",
              toolCallId: call.id,
              name: call.name,
              content: execution.output,
            });
          }

          send({ type: "status", phase: "thinking", label: "يحلّل النتائج…" });
        }

        await userSave.catch(() => undefined);

        await db.insert(messagesTable).values({
          id: messageId,
          conversationId,
          role: "assistant",
          content: finalText,
          reasoning: finalReasoning,
          model: payload.model,
          providerId: payload.providerId,
          attachments: [],
          activities: activities as never,
          toolCalls: allToolCalls as never,
          citations: citations as never,
          usage: usage as never,
          plan: plan as never,
          truncated,
          error: null,
          createdAt: new Date(),
        }).onConflictDoUpdate({
          target: messagesTable.id,
          set: {
            content: finalText,
            reasoning: finalReasoning,
            model: payload.model,
            providerId: payload.providerId,
            activities: activities as never,
            toolCalls: allToolCalls as never,
            citations: citations as never,
            usage: usage as never,
            plan: plan as never,
            truncated,
            error: null,
          },
        });

        const firstUserText =
          (payload.persistUserMessage === false ? incoming[0]?.content : incoming.find((m) => m.role === "user")?.content) ?? "";
        const autoTitle = firstUserText.trim().slice(0, 56);
        const isNewChat = !payload.conversationId;
        await db
          .update(conversationsTable)
          .set({
            updatedAt: new Date(),
            model: payload.model,
            providerId: payload.providerId,
            ...(isNewChat && autoTitle ? { title: autoTitle } : {}),
          })
          .where(sql`${conversationsTable.id} = ${conversationId}`);

        send({
          type: "done",
          messageId,
          conversationId,
          usage,
          citations,
          toolCalls: allToolCalls,
          activities,
          plan,
          finishReason,
          truncated,
          title: isNewChat && autoTitle ? autoTitle : undefined,
        });
      } catch (error) {
        const aborted = (error as Error)?.name === "AbortError";
        const isUpErr = error instanceof UpstreamApiError;
        const errorText = aborted
          ? "تم إيقاف التوليد قبل اكتمال الرد. يمكنك استكماله من آخر جزء محفوظ."
          : error instanceof Error ? error.message : "حدث خطأ غير متوقع أثناء الاستجابة.";
        await userSave.catch(() => undefined);
        // Persist partial output before closing the stream so a retry after a provider
        // failure or user stop can resume from the exact last text already received.
        try {
          // Persist even an empty interrupted assistant row. This gives the user a
          // stable message id to resume after an immediate provider/network failure.
          await db.insert(messagesTable).values({
            id: messageId,
            conversationId,
            role: "assistant",
            content: finalText,
            reasoning: finalReasoning,
            model: payload.model,
            providerId: payload.providerId,
            attachments: [],
            activities: activities as never,
            toolCalls: allToolCalls as never,
            citations: citations as never,
            usage: usage as never,
            plan: plan as never,
            truncated: true,
            error: errorText,
            createdAt: new Date(),
          }).onConflictDoUpdate({
            target: messagesTable.id,
            set: {
              content: finalText,
              reasoning: finalReasoning,
              activities: activities as never,
              toolCalls: allToolCalls as never,
              citations: citations as never,
              usage: usage as never,
              plan: plan as never,
              truncated: true,
              error: errorText,
            },
          });
        } catch {
          // A database outage can also prevent checkpoint persistence; keep the stream error visible.
        }
        if (aborted) {
          send({ type: "done", aborted: true, messageId, conversationId, usage, truncated: true });
          return;
        }
        send({
          type: "error",
          message: errorText,
          status: isUpErr ? error.status : undefined,
          paused: isUpErr ? error.paused : false,
          suggestedAlternative: isUpErr ? error.suggestedAlternative : undefined,
          retryable: isUpErr ? Boolean(error.retryable) : false,
          providerId: provider.id,
          model: payload.model,
          messageId,
          conversationId,
          usage,
          truncated: true,
        });
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
