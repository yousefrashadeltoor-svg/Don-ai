import { deepResearch, fetchPage, webSearch } from "./search";
import {
  createSandboxDir,
  deleteSandboxEntry,
  downloadFileToSandbox,
  editSandboxFile,
  execCommand,
  listTree,
  readSandboxFileWithLines,
  renameSandboxEntry,
  runCode,
  searchInSandbox,
  uploadToCloud,
  writeSandboxFile,
  zipWorkspace,
} from "./terminal";
import { compactToolOutput } from "./token-saver";
import type { CitationItem, PlanStep } from "./types";
import type { ToolSpec } from "./upstream";

export interface ToolContext {
  conversationId: string;
  messageId: string;
  tokenSaver?: boolean;
  getPlan: () => PlanStep[];
  setPlan: (steps: PlanStep[]) => void;
  reactToLatestUser?: (emoji: string) => Promise<{ messageId: string; reactions: { emoji: string; by: "user" | "assistant"; at: number }[] } | null>;
}

export interface ToolExecution {
  ok: boolean;
  output: string;
  data?: unknown;
  citations?: CitationItem[];
  meta?: Record<string, unknown>;
  error?: string;
  durationMs: number;
}

const json = (obj: Record<string, unknown>): Record<string, unknown> => ({ type: "object", properties: obj });

export const PLAN_TOOL: ToolSpec = {
  name: "update_plan",
  description:
    "Create or update the task checklist shown to the user. Call it FIRST for any multi-step job (project, research, multi-file edit), mark a step in_progress when you start it and completed right after it succeeds. Keep 3-12 concise steps.",
  parameters: json({
    steps: {
      type: "array",
      description: "Full ordered list of steps",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short step title" },
          status: { type: "string", enum: ["pending", "in_progress", "completed"] },
        },
        required: ["title", "status"],
      },
    },
  }),
};

export const WEB_SEARCH_TOOL: ToolSpec = {
  name: "web_search",
  description: "Search the public web; returns ranked results (title, url, domain, snippet). Use for current facts, docs, news, prices.",
  parameters: json({
    query: { type: "string", description: "Search query" },
    count: { type: "integer", description: "1-10 results", default: 5 },
  }),
};

export const DEEP_RESEARCH_TOOL: ToolSpec = {
  name: "deep_research",
  description: "Multi-source deep research: searches, fetches top unique sites in parallel, extracts clean text + preview images, returns a structured digest with citations.",
  parameters: json({
    topic: { type: "string", description: "Research topic" },
    sources: { type: "integer", description: "Unique sources (2-7)", default: 4 },
  }),
};

export const FETCH_URL_TOOL: ToolSpec = {
  name: "fetch_url",
  description: "Fetch a page and extract its clean readable text, title and preview image.",
  parameters: json({ url: { type: "string", description: "Absolute http/https URL" } }),
};

export const DOWNLOAD_FILE_TOOL: ToolSpec = {
  name: "download_file",
  description: "Download a file/image/script/dataset/asset from the internet into the workspace so it can be used, inspected or embedded in the project.",
  parameters: json({
    url: { type: "string", description: "Absolute http/https URL" },
    path: { type: "string", description: "Destination relative path (e.g. assets/logo.png)" },
  }),
};

export const TERMINAL_TOOL: ToolSpec = {
  name: "run_terminal",
  description: "Run a real bash command in the persistent Linux workspace (coreutils, git, curl, wget, python3, node, npm, gcc, ffmpeg…). cwd persists between calls.",
  parameters: json({
    command: { type: "string", description: "Shell command" },
    cwd: { type: "string", description: "Working directory (relative)" },
    timeout_ms: { type: "integer", description: "Max 240000", default: 45000 },
  }),
};

export const CODE_TOOL: ToolSpec = {
  name: "run_code",
  description: "Run a code snippet in the workspace sandbox (python, node, javascript, typescript, bash, ruby, go, rust, c, cpp, php, lua, r).",
  parameters: json({
    language: { type: "string", description: "Language" },
    code: { type: "string", description: "Source code" },
  }),
};

export const LIST_FILES_TOOL: ToolSpec = {
  name: "list_files",
  description: "List the workspace file/folder tree used by the IDE and live preview.",
  parameters: json({ path: { type: "string", description: "Relative directory (default root)" } }),
};

export const READ_FILE_TOOL: ToolSpec = {
  name: "read_file",
  description: "Read a workspace file with line numbers. ALWAYS call this before editing an existing file.",
  parameters: json({
    path: { type: "string", description: "Relative file path" },
    offset: { type: "integer", description: "1-indexed start line", default: 1 },
    limit: { type: "integer", description: "Max lines", default: 250 },
  }),
};

export const WRITE_FILE_TOOL: ToolSpec = {
  name: "write_file",
  description: "Create a new file or fully overwrite one (index.html, style.css, app.js…). Returns +added/-removed diff stats. Preview: /api/preview/<path>.",
  parameters: json({
    path: { type: "string", description: "Relative file path" },
    content: { type: "string", description: "Full file content" },
  }),
};

export const EDIT_FILE_TOOL: ToolSpec = {
  name: "edit_file",
  description:
    "Surgically patch an existing file WITHOUT rewriting it: pass old_text + new_text for an exact replacement, OR start_line + end_line + new_text to splice specific lines. Token-efficient and precise.",
  parameters: json({
    path: { type: "string", description: "Relative file path" },
    old_text: { type: "string", description: "Exact existing snippet to replace" },
    new_text: { type: "string", description: "Replacement text" },
    start_line: { type: "integer", description: "1-indexed start line (line mode)" },
    end_line: { type: "integer", description: "1-indexed end line (line mode)" },
    replace_all: { type: "boolean", description: "Replace all occurrences", default: false },
  }),
};

export const RENAME_TOOL: ToolSpec = {
  name: "rename_file",
  description: "Rename or move a file/folder inside the workspace.",
  parameters: json({
    from: { type: "string", description: "Current relative path" },
    to: { type: "string", description: "New relative path" },
  }),
};

export const SEARCH_FILES_TOOL: ToolSpec = {
  name: "search_files",
  description: "Grep a text pattern across workspace files; returns path:line matches.",
  parameters: json({ query: { type: "string", description: "Text to find" } }),
};

export const MKDIR_TOOL: ToolSpec = {
  name: "create_folder",
  description: "Create a folder in the workspace.",
  parameters: json({ path: { type: "string", description: "Relative folder path" } }),
};

export const DELETE_FILE_TOOL: ToolSpec = {
  name: "delete_file",
  description: "Delete a file or folder from the workspace.",
  parameters: json({ path: { type: "string", description: "Relative path" } }),
};

export const ZIP_TOOL: ToolSpec = {
  name: "export_zip",
  description: "Package the whole workspace (or a subfolder) into a downloadable .zip and return its path.",
  parameters: json({ path: { type: "string", description: "Folder to zip (default: whole workspace)" } }),
};

export const CLOUD_UPLOAD_TOOL: ToolSpec = {
  name: "publish_file",
  description: "Upload a workspace file (e.g. a project zip or standalone html) to a public no-account cloud host and return a shareable URL.",
  parameters: json({ path: { type: "string", description: "Relative file path to publish" } }),
};


export const REACT_TO_MESSAGE_TOOL: ToolSpec = {
  name: "react_to_message",
  description: "Add or remove one reaction on the latest user message in this conversation when a reaction is genuinely useful (for example, acknowledging a clear instruction or expressing uncertainty). Do not use this as a substitute for a textual answer.",
  parameters: json({ emoji: { type: "string", enum: ["👍", "👎", "❤️", "🎉", "🤔", "👀"] } }),
};

export function toolsFor(options: {
  webSearch: boolean;
  deepResearch?: boolean;
  terminal: boolean;
  codeMode?: boolean;
}): ToolSpec[] {
  const list: ToolSpec[] = [PLAN_TOOL, REACT_TO_MESSAGE_TOOL];
  if (options.webSearch || options.deepResearch) {
    list.push(WEB_SEARCH_TOOL, FETCH_URL_TOOL, DOWNLOAD_FILE_TOOL);
  }
  if (options.deepResearch) list.push(DEEP_RESEARCH_TOOL);
  if (options.terminal) {
    list.push(TERMINAL_TOOL, CODE_TOOL, DOWNLOAD_FILE_TOOL, ZIP_TOOL, CLOUD_UPLOAD_TOOL);
  }
  if (options.terminal || options.codeMode) {
    list.push(
      LIST_FILES_TOOL, READ_FILE_TOOL, WRITE_FILE_TOOL, EDIT_FILE_TOOL,
      RENAME_TOOL, SEARCH_FILES_TOOL, MKDIR_TOOL, DELETE_FILE_TOOL,
    );
  }
  const seen = new Set<string>();
  return list.filter((t) => (seen.has(t.name) ? false : (seen.add(t.name), true)));
}

function str(args: Record<string, unknown>, key: string, fallback = ""): string {
  const v = args[key];
  return typeof v === "string" ? v : fallback;
}

function num(args: Record<string, unknown>, key: string, fallback: number): number {
  const v = args[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<ToolExecution> {
  const started = Date.now();
  const maxOut = ctx.tokenSaver !== false ? 3600 : 12000;

  try {
    switch (name) {
      case "react_to_message": {
        const emoji = str(args, "emoji");
        const result = await ctx.reactToLatestUser?.(emoji);
        if (!result) return { ok: false, output: "No user message is available to react to.", error: "No user message", durationMs: Date.now() - started };
        return {
          ok: true,
          output: `Reaction ${emoji} ${result.reactions.some((r) => r.emoji === emoji && r.by === "assistant") ? "saved" : "removed"}.`,
          meta: { reaction: true, messageId: result.messageId, reactions: result.reactions },
          durationMs: Date.now() - started,
        };
      }

      case "update_plan": {
        const rawSteps = Array.isArray(args.steps) ? (args.steps as unknown[]) : [];
        const steps: PlanStep[] = rawSteps.map((s, i) => {
          const item = (s ?? {}) as Record<string, unknown>;
          const status = String(item.status ?? "pending");
          return {
            id: `step_${i}`,
            title: String(item.title ?? item.step ?? `Step ${i + 1}`).slice(0, 160),
            status:
              status === "completed" || status === "done"
                ? "done"
                : status === "in_progress" || status === "active"
                ? "active"
                : status === "error" || status === "failed"
                ? "error"
                : "pending",
          };
        });
        ctx.setPlan(steps);
        const done = steps.filter((s) => s.status === "done").length;
        return {
          ok: true,
          output: `Plan updated: ${done}/${steps.length} steps completed.\n${steps
            .map((s) => `${s.status === "done" ? "[x]" : s.status === "active" ? "[>]" : "[ ]"} ${s.title}`)
            .join("\n")}`,
          data: steps,
          meta: { plan: steps },
          durationMs: Date.now() - started,
        };
      }

      case "web_search": {
        const query = str(args, "query");
        const count = Math.min(Math.max(num(args, "count", 5), 1), 10);
        const results = await webSearch(query, count);
        const citations: CitationItem[] = results.map((r) => ({
          title: r.title, url: r.url, snippet: r.snippet, domain: r.domain,
          favicon: r.favicon, image: r.image, engine: r.engine,
        }));
        return {
          ok: true,
          output: compactToolOutput(
            results.length
              ? results.map((r, i) => `${i + 1}. ${r.title} (${r.domain})\n   ${r.url}\n   ${r.snippet}`).join("\n")
              : "No results found.",
            maxOut,
          ),
          data: results,
          citations,
          meta: { query, count: results.length },
          durationMs: Date.now() - started,
        };
      }

      case "deep_research": {
        const topic = str(args, "topic");
        const count = Math.min(Math.max(num(args, "sources", 4), 2), 7);
        const research = await deepResearch(topic, count);
        const citations: CitationItem[] = research.sources.map((r) => ({
          title: r.title, url: r.url, snippet: r.snippet, content: r.content,
          domain: r.domain, favicon: r.favicon, image: r.image, engine: r.engine,
        }));
        return {
          ok: true,
          output: compactToolOutput(research.digest || "No sources extracted.", maxOut + 1500),
          data: research.sources,
          citations,
          meta: { topic, count: research.sources.length },
          durationMs: Date.now() - started,
        };
      }

      case "fetch_url": {
        const url = str(args, "url");
        const page = await fetchPage(url, ctx.tokenSaver !== false ? 3200 : 8000);
        return {
          ok: true,
          output: compactToolOutput(`# ${page.title}\n${page.url}\n${page.text}`, maxOut),
          data: page,
          citations: [{
            title: page.title, url: page.url, domain: page.domain, favicon: page.favicon,
            image: page.image, content: page.text.slice(0, 1400), snippet: page.text.slice(0, 260),
          }],
          meta: { url: page.url, domain: page.domain, image: page.image },
          durationMs: Date.now() - started,
        };
      }

      case "download_file": {
        const result = await downloadFileToSandbox(str(args, "url"), str(args, "path") || undefined);
        return {
          ok: true,
          output: `Downloaded ${result.url} → ${result.path} (${result.size} bytes, ${result.mimeType}). Preview: /api/preview/${result.path}`,
          data: result,
          meta: { fileAction: "download", path: result.path, size: result.size, mimeType: result.mimeType, url: result.url },
          durationMs: Date.now() - started,
        };
      }

      case "run_terminal": {
        const command = str(args, "command");
        const timeout = Math.min(Math.max(num(args, "timeout_ms", 45000), 1000), 240000);
        const result = await execCommand(command, { timeoutMs: timeout, cwd: str(args, "cwd") || undefined });
        const output = [
          `$ ${command}`,
          result.stdout,
          result.stderr ? `stderr: ${result.stderr}` : "",
          `exit: ${result.exitCode ?? "signal"}${result.timedOut ? " (timeout)" : ""} | cwd: ${result.relativeCwd}`,
        ].filter(Boolean).join("\n");
        return {
          ok: !result.timedOut && result.exitCode === 0,
          output: compactToolOutput(output, maxOut),
          data: result,
          meta: { command, exitCode: result.exitCode, cwd: result.relativeCwd },
          durationMs: Date.now() - started,
        };
      }

      case "run_code": {
        const language = str(args, "language", "bash");
        const result = await runCode(language, str(args, "code"));
        const output = [
          `--- ${language} ---`,
          result.stdout,
          result.stderr ? `stderr: ${result.stderr}` : "",
          `exit: ${result.exitCode ?? "signal"}`,
        ].filter(Boolean).join("\n");
        return {
          ok: result.exitCode === 0,
          output: compactToolOutput(output, maxOut),
          data: result,
          meta: { language, exitCode: result.exitCode },
          durationMs: Date.now() - started,
        };
      }

      case "list_files": {
        const tree = await listTree(str(args, "path") || "", 4);
        const lines: string[] = [];
        const walk = (nodes: typeof tree, indent = "") => {
          for (const n of nodes) {
            lines.push(`${indent}${n.type === "dir" ? "📁" : "📄"} ${n.path}${n.type === "file" ? ` (${n.size}B)` : ""}`);
            if (n.children?.length) walk(n.children, indent + "  ");
          }
        };
        walk(tree);
        return {
          ok: true,
          output: compactToolOutput(lines.length ? lines.join("\n") : "(workspace is empty)", maxOut),
          data: tree,
          durationMs: Date.now() - started,
        };
      }

      case "read_file": {
        const res = await readSandboxFileWithLines(
          str(args, "path"),
          Math.max(1, num(args, "offset", 1)),
          Math.min(Math.max(1, num(args, "limit", 250)), 1000),
        );
        return {
          ok: true,
          output: compactToolOutput(`File: ${res.path} (${res.totalLines} lines)\n${res.numbered}`, maxOut + 2400),
          data: { path: res.path, totalLines: res.totalLines },
          meta: { path: res.path, totalLines: res.totalLines },
          durationMs: Date.now() - started,
        };
      }

      case "write_file": {
        const res = await writeSandboxFile(str(args, "path"), str(args, "content"));
        return {
          ok: true,
          output: `${res.created ? "Created" : "Updated"} ${res.path} (+${res.added} -${res.removed}). Preview: /api/preview/${res.path}`,
          data: res,
          meta: { fileAction: res.created ? "create" : "write", path: res.path, added: res.added, removed: res.removed, diff: res.diff.slice(0, 4000) },
          durationMs: Date.now() - started,
        };
      }

      case "edit_file": {
        const res = await editSandboxFile(str(args, "path"), {
          oldText: typeof args.old_text === "string" ? args.old_text : undefined,
          newText: typeof args.new_text === "string" ? args.new_text : "",
          startLine: typeof args.start_line === "number" ? args.start_line : undefined,
          endLine: typeof args.end_line === "number" ? args.end_line : undefined,
          replaceAll: Boolean(args.replace_all),
        });
        return {
          ok: true,
          output: `Edited ${res.path} (${res.matched}, +${res.added} -${res.removed})`,
          data: res,
          meta: { fileAction: "edit", path: res.path, added: res.added, removed: res.removed, matched: res.matched, diff: res.diff.slice(0, 4000) },
          durationMs: Date.now() - started,
        };
      }

      case "rename_file": {
        const res = await renameSandboxEntry(str(args, "from"), str(args, "to"));
        return {
          ok: true,
          output: `Renamed to ${res}`,
          data: { path: res },
          meta: { fileAction: "rename", path: res, from: str(args, "from") },
          durationMs: Date.now() - started,
        };
      }

      case "search_files": {
        const matches = await searchInSandbox(str(args, "query"), 30);
        return {
          ok: true,
          output: compactToolOutput(
            matches.length ? matches.map((m) => `${m.path}:${m.line}: ${m.text}`).join("\n") : "No matches found.",
            maxOut,
          ),
          data: matches,
          durationMs: Date.now() - started,
        };
      }

      case "create_folder": {
        const created = await createSandboxDir(str(args, "path"));
        return {
          ok: true,
          output: `Created folder ${created}`,
          data: { path: created },
          meta: { fileAction: "mkdir", path: created },
          durationMs: Date.now() - started,
        };
      }

      case "delete_file": {
        const removed = await deleteSandboxEntry(str(args, "path"));
        return {
          ok: true,
          output: `Deleted ${removed}`,
          data: { path: removed },
          meta: { fileAction: "delete", path: removed },
          durationMs: Date.now() - started,
        };
      }

      case "export_zip": {
        const res = await zipWorkspace(str(args, "path") || "");
        return {
          ok: true,
          output: `Zip created: ${res.path} (${(res.size / 1024).toFixed(1)} KB). Download: /api/files/export?format=zip&path=${encodeURIComponent(res.path)}`,
          data: res,
          meta: { fileAction: "zip", path: res.path, size: res.size },
          durationMs: Date.now() - started,
        };
      }

      case "publish_file": {
        const res = await uploadToCloud(str(args, "path"));
        return {
          ok: true,
          output: `Published to ${res.host}: ${res.url}`,
          data: res,
          meta: { fileAction: "publish", url: res.url, host: res.host, size: res.size },
          durationMs: Date.now() - started,
        };
      }

      default:
        return {
          ok: false,
          output: `Unknown tool: ${name}`,
          error: `Unknown tool: ${name}`,
          durationMs: Date.now() - started,
        };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, output: `Tool failed: ${message}`, error: message, durationMs: Date.now() - started };
  }
}
