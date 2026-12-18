# Don AI v2 — repair status

This is a source repair pass over the uploaded `don-ai-v2.zip`. The original archive is preserved separately and has not been overwritten.

## Implemented in this pass

| Area | Result | Notes |
|---|---|---|
| App root | Merged | Frontend, API routes, shared server libraries, and Drizzle schema now live under one Next.js root so Vercel can detect `package.json` and `src/app`. |
| Message editing | Fixed | Edits the existing user message, validates both conversation and message IDs, and removes later turns before requesting a new answer. |
| Reactions | Implemented | User reactions persist; the model has a real `react_to_message` tool; reactions are included in following model context. |
| Continue interrupted answer | Fixed | Reuses the exact assistant message ID; server resumes from the saved partial answer and retains prior usage, reasoning, tools, citations, plan, and reactions. Empty interrupted rows are also persisted so immediate provider errors can be retried. |
| Provider API key handling | Hardened | Provider list/save responses no longer return API key values. The UI only receives `hasApiKey`. |
| Production access gate | Added | `DON_APP_PASSWORD` protects API routes with an HTTP-only session cookie; production fails closed if no password is configured. |
| Usage accounting | Implemented with limits | Conversation and per-model usage is based on counts reported by the upstream provider. No fabricated token totals or credit amounts. |
| Model catalog and prices | Partial, source-backed | Uses live public catalogs and curated provider metadata; unknown prices stay unknown. Catalog supports up to 20,000 records per request, but this is not a verified exhaustive 20,000+ official registry. Provider/account availability can vary. |
| Local browser cache | Added | IndexedDB conversation snapshots/settings and a browser persistent-storage request. Browser storage can still be deleted, evicted, or lost with the device/profile. |
| IDE file operations | Improved | Fixes rename-in-folder behavior, remaps tabs/buffers after folder moves, cleans deleted descendants, catches upload failures, and reports save/rename/delete errors. |
| File previews | Improved | Supports local HTML, SVG, images, audio, video, PDF and common code/text formats through the workspace preview route. |
| Standalone HTML export | Improved | Inlines local CSS, local JS, media/fonts, CSS `url(...)` assets and nested local CSS imports when files are within the workspace and under the 8 MB per-asset limit. |
| Project export | Implemented | ZIP and self-contained HTML downloads; public third-party ZIP upload requires a confirmation warning. This is a temporary public file-host upload, not private cloud storage. |
| Workspace scratch area | Added | `.cache` and uploads/downloads live under the configured workspace root; ZIP excludes cache and `node_modules`. |
| Responsive IDE | Improved | Editor/preview panes use min-width constraints and responsive stacking; line-number gutter shares the editor scroll container. |
| Brand asset | Added | The supplied Joseph vector logo is stored locally at `public/joseph-logo.svg`. |

## Not implemented in this pass

These are large infrastructure/features and are deliberately not represented by fake controls:

- Projects/workspaces with shared project files, RAG, branching, isolated memory, cross-chat context, share links, permissions, trash/restore and export lifecycle.
- Multi-agent rooms with durable orchestration, provider-specific tool adapters, distributed mutex/file locks, shared terminal/search and conflict resolution.
- Long-running detached tasks that survive browser closure, server restarts or deployment replacement.
- A true cloud VM/container sandbox with persistent attached storage and unrestricted user terminal sessions.
- Exact billing/credits for providers that do not return charge data, including discounts, cached-token billing and account-specific pricing.
- A fully exhaustive official registry of every provider/model and every regional/account eligibility rule.
- A bundled offline set of 500+ official file-type logos; the existing file icon mapping remains in place.
- Full multi-user identity, roles, invitations and per-user data isolation.
- Guaranteed permanent browser-only storage. Browsers do not offer a non-deletable storage guarantee.

## Validation performed

- All TypeScript/TSX source files passed TypeScript's transpile/syntax diagnostics (zero parse diagnostics).
- API route and local alias-import paths were checked for missing source files.
- Full `npm run typecheck` and `npm run build` could not be completed in this execution environment because dependencies are not installed and outbound DNS to `registry.npmjs.org` is unavailable. The earlier `npm install` timed out for that reason. Do not treat syntax validation as a successful production build.
- No GitHub commit or Vercel deployment was made. The available Vercel `don-muse` project currently points at a different GitHub repository (`FUCKING-REPO`) and its latest deployment reports `NEXT_NO_VERSION`; no Supabase projects are currently visible to the connected Supabase account. Deploying this ZIP into that unrelated target without confirmation could overwrite the wrong app or database.
