import { extractDomain, siteFaviconUrl } from "./logos";
import type { SearchResult } from "./types";

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

function decodeEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function enrich(item: { title: string; url: string; snippet: string; engine: string }): SearchResult {
  const domain = extractDomain(item.url);
  return {
    ...item,
    domain,
    favicon: siteFaviconUrl(domain, 64),
  };
}

async function duckduckgo(query: string, count: number): Promise<SearchResult[]> {
  const body = new URLSearchParams({ q: query });
  const res = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": UA,
      accept: "text/html",
    },
    body,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`search failed (${res.status})`);
  const html = await res.text();
  const results: SearchResult[] = [];
  const linkRe =
    /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe =
    /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
  const snippets: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = snippetRe.exec(html)) !== null) {
    snippets.push(stripTags(m[1] ?? m[2] ?? ""));
  }
  let idx = 0;
  while ((m = linkRe.exec(html)) !== null && results.length < count) {
    const href = decodeEntities(m[1]);
    const urlMatch = href.match(/uddg=([^&]+)/);
    const url = urlMatch ? decodeURIComponent(urlMatch[1]) : href;
    if (!/^https?:\/\//i.test(url)) {
      idx += 1;
      continue;
    }
    results.push(
      enrich({
        title: stripTags(m[2]),
        url,
        snippet: snippets[idx] ?? "",
        engine: "duckduckgo",
      }),
    );
    idx += 1;
  }
  return results;
}

async function braveSearch(query: string, count: number): Promise<SearchResult[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return [];
  const res = await fetch(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${count}`,
    {
      headers: { "x-subscription-token": key, accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as {
    web?: { results?: { title: string; url: string; description?: string; thumbnail?: { src?: string } }[] };
  };
  return (data.web?.results ?? []).map((r) => ({
    ...enrich({
      title: r.title,
      url: r.url,
      snippet: r.description ?? "",
      engine: "brave",
    }),
    image: r.thumbnail?.src,
  }));
}

async function tavilySearch(query: string, count: number): Promise<SearchResult[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ api_key: key, query, max_results: count, include_images: true }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: { title: string; url: string; content?: string }[];
  };
  return (data.results ?? []).map((r) =>
    enrich({
      title: r.title,
      url: r.url,
      snippet: r.content ?? "",
      engine: "tavily",
    }),
  );
}

async function wikipedia(query: string, count: number): Promise<SearchResult[]> {
  const res = await fetch(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&format=json&srlimit=${count}`,
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: { search?: { title: string; snippet: string; pageid: number }[] };
  };
  return (data.query?.search ?? []).map((r) =>
    enrich({
      title: r.title,
      url: `https://en.wikipedia.org/?curid=${r.pageid}`,
      snippet: stripTags(r.snippet),
      engine: "wikipedia",
    }),
  );
}

export async function webSearch(query: string, count = 6): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  const attempts: (() => Promise<SearchResult[]>)[] = [
    () => braveSearch(q, count),
    () => tavilySearch(q, count),
    () => duckduckgo(q, count),
    () => wikipedia(q, count),
  ];
  for (const attempt of attempts) {
    try {
      const results = await attempt();
      if (results.length) return results.slice(0, count);
    } catch {
      /* try next backend */
    }
  }
  return [];
}

export interface FetchedPage {
  url: string;
  title: string;
  domain: string;
  favicon: string;
  image?: string;
  text: string;
  truncated: boolean;
}

export async function fetchPage(url: string, maxChars = 4800): Promise<FetchedPage> {
  const domain = extractDomain(url);
  const favicon = siteFaviconUrl(domain, 64);
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "text/html,text/plain;q=0.9" },
    signal: AbortSignal.timeout(15000),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`fetch failed (${res.status})`);
  const contentType = res.headers.get("content-type") ?? "";
  const raw = await res.text();
  let title = domain;
  let image: string | undefined;

  if (contentType.includes("html")) {
    const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) title = stripTags(titleMatch[1]) || domain;
    const ogMatch =
      raw.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i) ??
      raw.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i) ??
      raw.match(/<meta[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i);
    if (ogMatch?.[1]) {
      try {
        image = new URL(decodeEntities(ogMatch[1]), url).toString();
      } catch {
        /* ignore invalid image URL */
      }
    }
    const bodyMatch = raw.match(/<article[\s\S]*?<\/article>/i) ?? raw.match(/<main[\s\S]*?<\/main>/i);
    const cleaned = stripTags(bodyMatch ? bodyMatch[0] : raw);
    return {
      url,
      title,
      domain,
      favicon,
      image,
      text: cleaned.slice(0, maxChars),
      truncated: cleaned.length > maxChars,
    };
  }

  const cleaned = stripTags(raw);
  return {
    url,
    title,
    domain,
    favicon,
    text: cleaned.slice(0, maxChars),
    truncated: cleaned.length > maxChars,
  };
}

/**
 * Real multi-source Deep Research: searches broadly, fetches top unique pages
 * concurrently, and returns compacted structured findings + rich source citations.
 */
export async function deepResearch(
  topic: string,
  maxSources = 5,
): Promise<{ sources: SearchResult[]; digest: string }> {
  const results = await webSearch(topic, Math.min(maxSources + 3, 10));
  const picked: SearchResult[] = [];
  const seen = new Set<string>();
  for (const r of results) {
    const host = r.domain ?? extractDomain(r.url);
    if (seen.has(host)) continue;
    seen.add(host);
    picked.push(r);
    if (picked.length >= maxSources) break;
  }

  const pages = await Promise.all(
    picked.map(async (item) => {
      try {
        const page = await fetchPage(item.url, 1800);
        return {
          ...item,
          title: page.title || item.title,
          image: page.image ?? item.image,
          content: page.text,
          snippet: item.snippet || page.text.slice(0, 260),
        };
      } catch {
        return { ...item, content: item.snippet };
      }
    }),
  );

  const digest = pages
    .map(
      (p, i) =>
        `[${i + 1}] ${p.title} (${p.domain})\nURL: ${p.url}\n${(p.content ?? p.snippet).slice(0, 1200)}`,
    )
    .join("\n\n---\n\n");

  return { sources: pages, digest };
}
