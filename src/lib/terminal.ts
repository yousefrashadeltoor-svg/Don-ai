import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import os from "node:os";
import { createTwoFilesPatch } from "diff";

/**
 * Workspace for Don AI.
 *   <root>/            → user project files (the IDE + live preview serve from here)
 *   <root>/.cache/     → scratch files created by the model
 *   <root>/uploads/    → user attachments
 *   <root>/downloads/  → files fetched from the internet
 * Local/self-hosted deployments can point DON_WORKSPACE at durable storage.
 * Vercel function filesystems are ephemeral; /tmp is not a permanent volume.
 */
const SANDBOX_ROOT = path.resolve(process.env.DON_WORKSPACE ?? "/tmp/don-workspace");
const CACHE_DIR = path.join(SANDBOX_ROOT, ".cache");

const MAX_OUTPUT = 140_000;
const DEFAULT_TIMEOUT = 45_000;
const MAX_TIMEOUT = 240_000;

export interface ExecResult {
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  cwd: string;
  relativeCwd: string;
}

export function sandboxRoot(): string {
  ensureSandboxSync();
  return SANDBOX_ROOT;
}

export function cacheDir(): string {
  ensureSandboxSync();
  return CACHE_DIR;
}

function ensureSandboxSync(): string {
  try {
    fsSync.mkdirSync(SANDBOX_ROOT, { recursive: true });
    fsSync.mkdirSync(CACHE_DIR, { recursive: true });
  } catch {
    /* ignore */
  }
  return SANDBOX_ROOT;
}

export async function ensureSandbox(): Promise<string> {
  await fs.mkdir(SANDBOX_ROOT, { recursive: true });
  await fs.mkdir(CACHE_DIR, { recursive: true });
  return SANDBOX_ROOT;
}

/** Resolve any path safely inside the workspace root. */
export function resolveInSandbox(userPath?: string): string {
  const root = ensureSandboxSync();
  const clean = (userPath ?? "").trim().replace(/^\/+/, "");
  const target = clean ? clean.replace(/^~(?=\/|$)/, "") : "";
  const resolved = target ? path.resolve(root, target) : root;
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Path escapes the workspace sandbox");
  }
  return resolved;
}

export function relativeToSandbox(absPath: string): string {
  const rel = path.relative(SANDBOX_ROOT, absPath);
  return rel || ".";
}

/** Real bash execution with persistent cwd tracking. */
export function execCommand(
  command: string,
  options: { cwd?: string; timeoutMs?: number; env?: Record<string, string> } = {},
): Promise<ExecResult> {
  const started = Date.now();
  const timeoutMs = Math.min(options.timeoutMs ?? DEFAULT_TIMEOUT, MAX_TIMEOUT);
  let cwd = SANDBOX_ROOT;
  try {
    cwd = resolveInSandbox(options.cwd);
  } catch {
    cwd = SANDBOX_ROOT;
  }

  const marker = `__DONAI_PWD_${Date.now()}__`;
  const wrapped = `${command}\n__rc=$?\nprintf "\\n${marker}%s${marker}\\n" "$PWD"\nexit $__rc`;

  return new Promise<ExecResult>((resolve) => {
    const child = spawn("/bin/bash", ["-lc", wrapped], {
      cwd,
      env: {
        ...process.env,
        HOME: SANDBOX_ROOT,
        TMPDIR: CACHE_DIR,
        TERM: "xterm-256color",
        LANG: "C.UTF-8",
        DON_WORKSPACE: SANDBOX_ROOT,
        PWD: cwd,
        ...options.env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (c: Buffer) => {
      if (stdout.length < MAX_OUTPUT) stdout += c.toString();
    });
    child.stderr.on("data", (c: Buffer) => {
      if (stderr.length < MAX_OUTPUT) stderr += c.toString();
    });

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let nextCwd = cwd;
      const re = new RegExp(`\\n?${marker}([^\\n]*)${marker}\\n?`);
      const m = stdout.match(re);
      if (m) {
        const candidate = m[1].trim();
        if (candidate.startsWith(SANDBOX_ROOT)) nextCwd = candidate;
        stdout = stdout.replace(re, "");
      }
      resolve({
        command,
        stdout: stdout.slice(0, MAX_OUTPUT).replace(/\n$/, ""),
        stderr: stderr.slice(0, MAX_OUTPUT),
        exitCode,
        timedOut,
        durationMs: Date.now() - started,
        cwd: nextCwd,
        relativeCwd: relativeToSandbox(nextCwd),
      });
    };

    child.on("error", (error) => {
      stderr += `\n${error.message}`;
      finish(null);
    });
    child.on("close", (code) => finish(code));
  });
}

export interface FileEntry {
  name: string;
  path: string;
  type: "file" | "dir";
  size: number;
  modified: string;
  children?: FileEntry[];
}

export async function listDirectory(target?: string, opts: { includeHidden?: boolean } = {}): Promise<FileEntry[]> {
  const root = await ensureSandbox();
  const dir = resolveInSandbox(target);
  const items = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: FileEntry[] = [];
  for (const item of items) {
    if (!opts.includeHidden && item.name.startsWith(".")) continue;
    const full = path.join(dir, item.name);
    let size = 0;
    let modified = new Date().toISOString();
    try {
      const stat = await fs.lstat(full);
      size = stat.size;
      modified = stat.mtime.toISOString();
    } catch {
      /* ignore */
    }
    out.push({
      name: item.name,
      path: path.relative(root, full) || ".",
      type: item.isDirectory() ? "dir" : "file",
      size,
      modified,
    });
  }
  return out.sort((a, b) =>
    a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1,
  );
}

export async function listTree(target = "", depth = 5): Promise<FileEntry[]> {
  if (depth <= 0) return [];
  const entries = await listDirectory(target);
  const out: FileEntry[] = [];
  for (const entry of entries) {
    if (entry.name === "node_modules") continue;
    if (entry.type === "dir") {
      entry.children = await listTree(entry.path, depth - 1);
    }
    out.push(entry);
  }
  return out;
}

export async function readSandboxFile(target: string): Promise<string> {
  const file = resolveInSandbox(target);
  const stat = await fs.stat(file);
  if (stat.size > 2_000_000) throw new Error("File is larger than 2 MB");
  return fs.readFile(file, "utf8");
}

export async function readSandboxFileWithLines(
  target: string,
  offset = 1,
  limit = 400,
): Promise<{ path: string; totalLines: number; content: string; numbered: string }> {
  const raw = await readSandboxFile(target);
  const lines = raw.split(/\r?\n/);
  const startIdx = Math.max(0, offset - 1);
  const slice = lines.slice(startIdx, startIdx + limit);
  const numbered = slice.map((line, i) => `${startIdx + i + 1}: ${line}`).join("\n");
  return {
    path: relativeToSandbox(resolveInSandbox(target)),
    totalLines: lines.length,
    content: raw,
    numbered,
  };
}

function countDiff(diffText: string): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const line of diffText.split("\n")) {
    if (line.startsWith("+") && !line.startsWith("+++")) added += 1;
    else if (line.startsWith("-") && !line.startsWith("---")) removed += 1;
  }
  return { added, removed };
}

export async function writeSandboxFile(
  target: string,
  content: string,
): Promise<{ path: string; added: number; removed: number; diff: string; created: boolean }> {
  const file = resolveInSandbox(target);
  await fs.mkdir(path.dirname(file), { recursive: true });
  let prev = "";
  let created = true;
  try {
    prev = await fs.readFile(file, "utf8");
    created = false;
  } catch {
    created = true;
  }
  await fs.writeFile(file, content, "utf8");
  const rel = relativeToSandbox(file);
  const diff = createTwoFilesPatch(rel, rel, prev, content, "", "", { context: 2 });
  const { added, removed } = countDiff(diff);
  return { path: rel, added, removed, diff, created };
}

/** Surgical exact/line-range edit — lets the AI patch one token or line only. */
export async function editSandboxFile(
  target: string,
  opts: { oldText?: string; newText?: string; startLine?: number; endLine?: number; replaceAll?: boolean },
): Promise<{ path: string; added: number; removed: number; diff: string; matched: string }> {
  const file = resolveInSandbox(target);
  const prev = await fs.readFile(file, "utf8");
  let next = prev;
  let matched = "";

  if (typeof opts.startLine === "number" && opts.startLine >= 1) {
    const lines = prev.split(/\r?\n/);
    const startIdx = opts.startLine - 1;
    const endIdx = typeof opts.endLine === "number" ? opts.endLine : opts.startLine;
    lines.splice(startIdx, Math.max(0, endIdx - startIdx), ...(opts.newText ?? "").split(/\r?\n/));
    next = lines.join("\n");
    matched = `lines ${opts.startLine}-${endIdx}`;
  } else if (typeof opts.oldText === "string" && opts.oldText.length > 0) {
    if (opts.replaceAll) {
      if (!prev.includes(opts.oldText)) throw new Error(`Text not found in ${target}`);
      next = prev.split(opts.oldText).join(opts.newText ?? "");
      matched = "all occurrences";
    } else {
      const idx = prev.indexOf(opts.oldText);
      if (idx !== -1) {
        next = prev.slice(0, idx) + (opts.newText ?? "") + prev.slice(idx + opts.oldText.length);
        matched = "exact";
      } else {
        const normOld = opts.oldText.trim();
        const normIdx = prev.indexOf(normOld);
        if (normIdx === -1) throw new Error(`Exact text not found in ${target}. Read the file with line numbers first.`);
        next = prev.slice(0, normIdx) + (opts.newText ?? "") + prev.slice(normIdx + normOld.length);
        matched = "trimmed";
      }
    }
  } else {
    throw new Error("Provide oldText+newText or startLine+endLine+newText");
  }

  await fs.writeFile(file, next, "utf8");
  const rel = relativeToSandbox(file);
  const diff = createTwoFilesPatch(rel, rel, prev, next, "", "", { context: 2 });
  const { added, removed } = countDiff(diff);
  return { path: rel, added, removed, diff, matched };
}

export async function createSandboxDir(target: string): Promise<string> {
  const dir = resolveInSandbox(target);
  await fs.mkdir(dir, { recursive: true });
  return relativeToSandbox(dir);
}

export async function deleteSandboxEntry(target: string): Promise<string> {
  const full = resolveInSandbox(target);
  if (full === SANDBOX_ROOT) throw new Error("Cannot delete workspace root");
  await fs.rm(full, { recursive: true, force: true });
  return relativeToSandbox(full);
}

export async function renameSandboxEntry(from: string, to: string): Promise<string> {
  const src = resolveInSandbox(from);
  const dest = resolveInSandbox(to);
  if (src === SANDBOX_ROOT) throw new Error("Cannot rename workspace root");
  await fs.mkdir(path.dirname(dest), { recursive: true });
  if (src !== dest) {
    const destinationExists = await fs.access(dest).then(() => true).catch(() => false);
    if (destinationExists) throw new Error(`Destination already exists: ${relativeToSandbox(dest)}`);
  }
  await fs.rename(src, dest);
  return relativeToSandbox(dest);
}

export async function searchInSandbox(
  query: string,
  maxMatches = 40,
): Promise<{ path: string; line: number; text: string }[]> {
  await ensureSandbox();
  const needle = query.toLowerCase();
  const results: { path: string; line: number; text: string }[] = [];

  async function walk(dir: string) {
    if (results.length >= maxMatches) return;
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      if (results.length >= maxMatches) return;
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        await walk(full);
        continue;
      }
      const stat = await fs.stat(full).catch(() => null);
      if (!stat || stat.size > 400_000) continue;
      const text = await fs.readFile(full, "utf8").catch(() => "");
      if (!text || text.includes("\0")) continue;
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length && results.length < maxMatches; i += 1) {
        if (lines[i].toLowerCase().includes(needle)) {
          results.push({ path: relativeToSandbox(full), line: i + 1, text: lines[i].slice(0, 200) });
        }
      }
    }
  }

  await walk(SANDBOX_ROOT);
  return results;
}

export async function downloadFileToSandbox(
  url: string,
  targetPath?: string,
): Promise<{ path: string; size: number; mimeType: string; url: string }> {
  await ensureSandbox();
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http/https downloads are supported");
  }
  const res = await fetch(url, {
    headers: { "user-agent": "DonAI/2.0 (+workspace)" },
    signal: AbortSignal.timeout(45000),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > 50 * 1024 * 1024) throw new Error("File exceeds 50 MB limit");
  const derived = targetPath?.trim() || path.join("downloads", path.basename(parsed.pathname) || `file_${Date.now()}`);
  const file = resolveInSandbox(derived);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buffer);
  return {
    path: relativeToSandbox(file),
    size: buffer.length,
    mimeType: res.headers.get("content-type") ?? "application/octet-stream",
    url,
  };
}

export async function writeBinarySandboxFile(target: string, buffer: Buffer): Promise<{ path: string; size: number }> {
  const file = resolveInSandbox(target);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buffer);
  return { path: relativeToSandbox(file), size: buffer.length };
}

/** Zip a workspace folder (or the whole workspace) using the system `zip`. */
export async function zipWorkspace(
  target = "",
  outName = `don-project-${Date.now()}.zip`,
): Promise<{ path: string; size: number; fileName: string }> {
  await ensureSandbox();
  const src = resolveInSandbox(target);
  const outDir = CACHE_DIR;
  await fs.mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, outName);
  await fs.rm(outFile, { force: true });

  const relSrc = relativeToSandbox(src);
  const patterns = relSrc === "." ? ["."] : [relSrc];
  const result = await execCommand(
    `cd ${JSON.stringify(SANDBOX_ROOT)} && zip -r -q -X ${JSON.stringify(outFile)} ${patterns
      .map((p) => JSON.stringify(p))
      .join(" ")} -x ".cache/*" -x "*/.cache/*" -x "node_modules/*" -x "*/node_modules/*"`,
    { timeoutMs: 120000 },
  );
  const stat = await fs.stat(outFile).catch(() => null);
  if (!stat) throw new Error(result.stderr || "Failed to create zip archive");
  return { path: relativeToSandbox(outFile), size: stat.size, fileName: outName };
}

/**
 * Build a single self-contained HTML file: inlines local CSS, JS, images and
 * fonts as data URIs so the exported page works anywhere offline.
 */
export async function bundleSingleHtml(entry = "index.html"): Promise<{ html: string; size: number }> {
  const root = await ensureSandbox();
  const entryAbs = resolveInSandbox(entry);
  let html = await fs.readFile(entryAbs, "utf8");
  const baseDir = path.dirname(entryAbs);

  const toDataUrl = async (absPath: string): Promise<string | null> => {
    try {
      const buf = await fs.readFile(absPath);
      if (buf.length > 8 * 1024 * 1024) return null;
      const ext = path.extname(absPath).toLowerCase();
      const mime =
        ext === ".svg" ? "image/svg+xml"
        : ext === ".png" ? "image/png"
        : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg"
        : ext === ".gif" ? "image/gif"
        : ext === ".webp" ? "image/webp"
        : ext === ".avif" ? "image/avif"
        : ext === ".ico" ? "image/x-icon"
        : ext === ".mp4" ? "video/mp4"
        : ext === ".webm" ? "video/webm"
        : ext === ".mov" ? "video/quicktime"
        : ext === ".mp3" ? "audio/mpeg"
        : ext === ".m4a" ? "audio/mp4"
        : ext === ".ogg" ? "audio/ogg"
        : ext === ".wav" ? "audio/wav"
        : ext === ".woff2" ? "font/woff2"
        : ext === ".woff" ? "font/woff"
        : ext === ".ttf" ? "font/ttf"
        : "application/octet-stream";
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch {
      return null;
    }
  };

  const resolveLocal = (ref: string, fromDir = baseDir): string | null => {
    if (!ref || /^(https?:|data:|\/\/|#|mailto:|blob:)/i.test(ref)) return null;
    let cleanRef = ref.split(/[?#]/, 1)[0];
    try { cleanRef = decodeURIComponent(cleanRef); } catch { return null; }
    cleanRef = cleanRef.replace(/^\.\//, "");
    const abs = path.resolve(fromDir, cleanRef);
    const relative = path.relative(root, abs);
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null;
    return abs;
  };

  // Resolve local url(...) and @import references relative to each stylesheet,
  // not relative to the HTML document. This preserves CSS backgrounds and fonts.
  const inlineCssAssets = async (
    source: string,
    cssFile: string,
    depth = 0,
    visited = new Set<string>(),
  ): Promise<string> => {
    if (depth > 5 || visited.has(cssFile)) return source;
    visited.add(cssFile);
    let css = source;

    const importRe = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi;
    const imports = [...css.matchAll(importRe)];
    for (const match of imports) {
      const ref = match[1];
      const abs = resolveLocal(ref, path.dirname(cssFile));
      if (!abs || !/\.css$/i.test(abs) || visited.has(abs)) continue;
      const imported = await fs.readFile(abs, "utf8").catch(() => "");
      if (imported) {
        const expanded = await inlineCssAssets(imported, abs, depth + 1, visited);
        css = css.replace(match[0], `\n${expanded}\n`);
      }
    }

    const urlRe = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
    const refs = [...css.matchAll(urlRe)];
    for (const match of refs) {
      const ref = match[2].trim();
      const abs = resolveLocal(ref, path.dirname(cssFile));
      if (!abs || /\.(css|html?)$/i.test(abs)) continue;
      const dataUrl = await toDataUrl(abs);
      if (dataUrl) css = css.replace(match[0], `url("${dataUrl}")`);
    }
    return css;
  };

  // Inline <link rel="stylesheet"> including relative CSS asset URLs.
  const linkRe = /<link[^>]+rel=["']stylesheet["'][^>]*>/gi;
  const links = html.match(linkRe) ?? [];
  for (const tag of links) {
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    const abs = href ? resolveLocal(href) : null;
    if (!abs) continue;
    const rawCss = await fs.readFile(abs, "utf8").catch(() => "");
    const css = rawCss ? await inlineCssAssets(rawCss, abs) : "";
    if (css) html = html.replace(tag, `<style>\n${css}\n</style>`);
  }

  // Also bundle assets referenced by styles already embedded in the HTML.
  const inlineStyleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  for (const match of [...html.matchAll(inlineStyleRe)]) {
    const expanded = await inlineCssAssets(match[1], entryAbs);
    html = html.replace(match[0], match[0].replace(match[1], expanded));
  }

  // Inline <script src>
  const scriptRe = /<script[^>]+src=["'][^"']+["'][^>]*><\/script>/gi;
  for (const tag of html.match(scriptRe) ?? []) {
    const src = tag.match(/src=["']([^"']+)["']/i)?.[1];
    const abs = src ? resolveLocal(src) : null;
    if (!abs) continue;
    const js = await fs.readFile(abs, "utf8").catch(() => "");
    if (js) html = html.replace(tag, `<script>\n${js}\n</script>`);
  }

  // Inline images / media / fonts referenced in attributes and CSS url()
  const attrRe = /(src|href|poster)=["']([^"']+)["']/gi;
  const replacements = new Map<string, string>();
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(html)) !== null) {
    const ref = m[2];
    if (replacements.has(ref)) continue;
    const abs = resolveLocal(ref);
    if (!abs) continue;
    if (!/\.(png|jpe?g|gif|webp|svg|ico|avif|mp4|webm|mp3|wav|woff2?|ttf)$/i.test(abs)) continue;
    const dataUrl = await toDataUrl(abs);
    if (dataUrl) replacements.set(ref, dataUrl);
  }
  for (const [from, to] of replacements) {
    html = html.split(`"${from}"`).join(`"${to}"`).split(`'${from}'`).join(`'${to}'`);
  }

  return { html, size: Buffer.byteLength(html) };
}

/**
 * Publish a workspace file (or zip) to a public, no-account file host so the
 * user gets a real shareable cloud URL. Tries several open hosts in order.
 */
export async function uploadToCloud(target: string): Promise<{ url: string; host: string; size: number }> {
  const file = resolveInSandbox(target);
  const stat = await fs.stat(file);
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(await fs.readFile(file))]), path.basename(file));

  const attempts: { host: string; url: string; init?: RequestInit; parse: (j: unknown) => string }[] = [
    {
      host: "tmpfiles.org",
      url: "https://tmpfiles.org/api/v1/upload",
      parse: (j) => {
        const u = (j as { data?: { url?: string } })?.data?.url;
        return u ? u.replace("tmpfiles.org/", "tmpfiles.org/dl/") : "";
      },
    },
    {
      host: "0x0.st",
      url: "https://0x0.st",
      parse: () => "",
    },
  ];

  for (const attempt of attempts) {
    try {
      const body = attempt.host === "0x0.st" ? form : form;
      const res = await fetch(attempt.url, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (attempt.host === "0x0.st") {
        const u = text.trim();
        if (u.startsWith("http")) return { url: u, host: attempt.host, size: stat.size };
        continue;
      }
      const parsed = attempt.parse(JSON.parse(text));
      if (parsed) return { url: parsed, host: attempt.host, size: stat.size };
    } catch {
      /* try next host */
    }
  }
  throw new Error("تعذّر رفع الملف إلى أي مضيف سحابي عام");
}

export interface CodeResult extends ExecResult {
  language: string;
  file: string;
}

const LANGUAGE_MAP: Record<string, { ext: string; runner: (f: string) => string }> = {
  python: { ext: "py", runner: (f) => `python3 ${f}` },
  python3: { ext: "py", runner: (f) => `python3 ${f}` },
  py: { ext: "py", runner: (f) => `python3 ${f}` },
  node: { ext: "mjs", runner: (f) => `node ${f}` },
  nodejs: { ext: "mjs", runner: (f) => `node ${f}` },
  javascript: { ext: "mjs", runner: (f) => `node ${f}` },
  js: { ext: "mjs", runner: (f) => `node ${f}` },
  typescript: { ext: "ts", runner: (f) => `npx --yes tsx ${f}` },
  ts: { ext: "ts", runner: (f) => `npx --yes tsx ${f}` },
  bash: { ext: "sh", runner: (f) => `bash ${f}` },
  sh: { ext: "sh", runner: (f) => `bash ${f}` },
  shell: { ext: "sh", runner: (f) => `bash ${f}` },
  ruby: { ext: "rb", runner: (f) => `ruby ${f}` },
  go: { ext: "go", runner: (f) => `go run ${f}` },
  rust: { ext: "rs", runner: (f) => `rustc -o .cache/don_out ${f} && ./.cache/don_out` },
  c: { ext: "c", runner: (f) => `gcc ${f} -o .cache/don_out && ./.cache/don_out` },
  cpp: { ext: "cpp", runner: (f) => `g++ ${f} -o .cache/don_out && ./.cache/don_out` },
  "c++": { ext: "cpp", runner: (f) => `g++ ${f} -o .cache/don_out && ./.cache/don_out` },
  php: { ext: "php", runner: (f) => `php ${f}` },
  lua: { ext: "lua", runner: (f) => `lua ${f}` },
  r: { ext: "r", runner: (f) => `Rscript ${f}` },
};

export async function runCode(language: string, code: string): Promise<CodeResult> {
  await ensureSandbox();
  const lang = (language || "bash").toLowerCase();
  const spec = LANGUAGE_MAP[lang] ?? LANGUAGE_MAP.bash;
  const fileName = `.cache/run_${Date.now()}.${spec.ext}`;
  const file = path.join(SANDBOX_ROOT, fileName);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, code, "utf8");
  const result = await execCommand(spec.runner(fileName), { timeoutMs: 60000 });
  await fs.unlink(file).catch(() => undefined);
  return { ...result, language: lang, file: fileName };
}

export function runtimeInfo() {
  ensureSandboxSync();
  return {
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    cpus: os.cpus().length,
    memory: `${Math.round(os.totalmem() / 1024 / 1024 / 1024)} GB`,
    workspace: SANDBOX_ROOT,
    cache: CACHE_DIR,
    node: process.version,
    internet: true,
  };
}

export function workspaceStats() {
  ensureSandboxSync();
  let files = 0;
  let bytes = 0;
  const walk = (dir: string) => {
    for (const e of fsSync.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules") continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else {
        files += 1;
        try {
          bytes += fsSync.statSync(full).size;
        } catch {
          /* ignore */
        }
      }
    }
  };
  try {
    walk(SANDBOX_ROOT);
  } catch {
    /* ignore */
  }
  return { files, bytes };
}
