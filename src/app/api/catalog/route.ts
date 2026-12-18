import { NextResponse } from "next/server";
import { getCatalog, getCatalogFast, warmCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/catalog
 *  fast=1      → instant curated list (+ DB cache if warm) and background full build
 *  refresh=1   → force full rebuild
 *  q=          → search providers & models
 *  source=     → curated | models.dev | openrouter | litellm
 *  group=      → Featured | Global majors | ...
 *  apiType=    → openai-chat | openai-responses | anthropic | gemini
 *  pricing=    → free | paid
 *  capability= → reasoning | vision | tools
 *  modelsFor=  → provider id (returns that provider's models only)
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fast = url.searchParams.get("fast") === "1";
  const force = url.searchParams.get("refresh") === "1";
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const source = url.searchParams.get("source") ?? "";
  const group = url.searchParams.get("group") ?? "";
  const apiType = url.searchParams.get("apiType") ?? "";
  const pricing = url.searchParams.get("pricing") ?? "";
  const capability = url.searchParams.get("capability") ?? "";
  const modelsFor = url.searchParams.get("modelsFor") ?? "";
  const requestedLimit = Number(url.searchParams.get("limit") ?? 400);
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 20000)) : 400;
  const offset = Number(url.searchParams.get("offset") ?? 0);
  const sort = url.searchParams.get("sort") ?? "name";

  if (force) warmCatalog(true);
  const catalog = fast ? await getCatalogFast() : await getCatalog(force);
  if (fast && !catalog.complete) warmCatalog(false);

  let providers = catalog.providers;
  if (source) providers = providers.filter((p) => p.source === source);
  if (group) providers = providers.filter((p) => (p.group ?? "Other") === group);
  if (apiType) providers = providers.filter((p) => p.apiType === apiType);
  if (q) {
    providers = providers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.domain ?? "").toLowerCase().includes(q) ||
        (p.baseUrl ?? "").toLowerCase().includes(q),
    );
  }
  if (pricing === "free") {
    providers = providers.filter(
      (p) => p.freeTier || p.models.some((m) => m.pricing === "free"),
    );
  } else if (pricing === "paid") {
    providers = providers.filter((p) => p.models.some((m) => m.pricing === "paid"));
  }

  const providerIds = new Set(providers.map((p) => p.id));
  let models = catalog.models.filter((m) => providerIds.has(m.providerId));
  if (modelsFor) models = models.filter((m) => m.providerId === modelsFor);
  if (pricing) models = models.filter((m) => m.pricing === pricing);
  if (capability === "reasoning") models = models.filter((m) => m.reasoning);
  else if (capability === "vision") models = models.filter((m) => m.attachment || m.inputModalities.includes("image"));
  else if (capability === "tools") models = models.filter((m) => m.toolCall);
  if (q && !modelsFor) {
    models = models.filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q));
  }

  if (sort === "models") {
    providers = [...providers].sort((a, b) => b.models.length - a.models.length);
  } else if (sort === "verified") {
    providers = [...providers].sort((a, b) => Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
  } else {
    providers = [...providers].sort((a, b) => a.name.localeCompare(b.name));
  }

  const modelsPage = models.slice(offset, offset + limit);
  const groups = [...new Set(providers.map((p) => p.group ?? "Other"))];
  const freeCount = catalog.models.filter((m) => m.pricing === "free").length;
  const paidCount = catalog.models.filter((m) => m.pricing === "paid").length;

  return NextResponse.json({
    providers: providers.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      baseUrl: p.baseUrl,
      apiType: p.apiType,
      env: p.env,
      doc: p.doc,
      keyUrl: p.keyUrl,
      domain: p.domain,
      logo: p.logo,
      group: p.group ?? "Other",
      freeTier: Boolean(p.freeTier),
      needsBaseUrl: Boolean(p.needsBaseUrl),
      source: p.source,
      verified: p.verified,
      modelCount: p.models.length,
    })),
    models: modelsPage,
    total: models.length,
    providerCount: providers.length,
    catalogProviderCount: catalog.providers.length,
    modelCount: catalog.models.length,
    freeModelCount: freeCount,
    paidModelCount: paidCount,
    groups,
    complete: catalog.complete,
    sources: catalog.sources,
    fetchedAt: catalog.fetchedAt,
  });
}
