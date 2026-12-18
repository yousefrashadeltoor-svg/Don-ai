# Don AI v2

Don AI v2 is a Next.js application with a PostgreSQL-backed chat/provider store and a server-side workspace for project files, code execution, and previews. The original upload split frontend, backend, and database code into separate trees; this distribution merges those source trees into the repository root so Next.js can discover `package.json`, `src/app`, API routes, and database modules from one project root.

## Run locally

Requirements: Node.js 22+, PostgreSQL 14+ (or a compatible PostgreSQL service), and the system `bash` and `zip` commands for the coding workspace/export tools.

1. Copy `.env.example` to `.env.local`.
2. Set `DATABASE_URL` to a PostgreSQL connection string.
3. Set `DON_APP_PASSWORD` to a long, unique password before exposing the app to the internet.
4. Install packages with `npm install`.
5. Create/update the database schema with `npm run db:push`.
6. Start with `npm run dev`; build with `npm run build`.

`drizzle.config.ts` reads `DATABASE_URL` from the environment; no database password is committed in source. The application build can compile without connecting to PostgreSQL, but runtime API requests that use the database require a valid `DATABASE_URL`.

## Deploy on Vercel

Use the repository root as the Vercel Root Directory, the `npm run build` build command, and Node.js 22. Configure these environment variables in the Vercel project before opening the site:

- `DATABASE_URL`: PostgreSQL connection string from a database provider.
- `DON_APP_PASSWORD`: private workspace password. Do not put a password or provider API key in frontend code.

The API proxy requires a valid `don_session` cookie for API routes. In production it fails closed with HTTP 503 until `DON_APP_PASSWORD` is configured. This is a single shared-password gate for a personal instance, not a full multi-user identity/roles system.

## Workspace storage and execution limits

The coding workspace defaults to `/tmp/don-workspace`. For local or self-hosted deployments, set `DON_WORKSPACE` to a durable directory on a persistent disk. Vercel Function filesystems are ephemeral and per-invocation/runtime; do not rely on `/tmp` for permanent project files. A Vercel deployment does not provide a durable Linux home directory or an always-running terminal. A separate durable sandbox/VM/workflow worker and persistent volume are required for long jobs that must continue after browser closure or deployment restarts.

The current request route is bounded by the Vercel Function maximum duration and the tool execution timeout. It cannot promise a two-hour uninterruptible task. Closing the browser also removes the live stream; saved messages and received partial answers can be resumed, but that is not the same as a detached durable job queue.

## PWA and offline behavior

Don AI is installable as a PWA. Its service worker caches the app shell and same-origin static assets after a successful visit, then can serve the last cached shell when the network is unavailable. API requests, authentication responses, uploads and model streams are deliberately not cached. Previously cached conversations/settings can be read from IndexedDB; model inference, provider calls, web search, cloud sync and remote terminal operations still require an internet connection. Offline mode is not a full duplicate of the online service.

The browser stores a local IndexedDB cache and asks the browser for persistent storage. Browser storage is still subject to browser/device policies, user clearing, profile deletion, storage eviction, and device loss. It is not a non-deletable vault or a backup and it does not replace the server database. Export important conversations/projects regularly.

## Catalog, model pricing, and usage accounting

The model catalog merges currently available public catalogs and curated presets. It can list up to 20,000 records per request, but no source guarantees that every provider's entire live catalog or every model worldwide is represented. Catalog metadata may lag provider changes. Prices are displayed only when the upstream source supplies a price; missing data is classified as **unknown**, not free. Curated provider presets are not a substitute for checking the provider's current official pricing and account availability.

Token totals in a conversation are based only on token usage actually returned by the upstream provider. When a provider omits usage, Don AI does not invent a count. These token totals do not equal the account's exact bill/credits unless the provider returns a charge amount; provider discounts, caching, routing, taxes, and billing policies are not inferred.

## Implemented in this repair pass

- Merged the source trees into a build-root Next.js app; added environment-driven Drizzle config and database initialization on demand.
- Fixed message editing to update the same message and truncate stale later turns; tightened conversation/message matching.
- Added user/model reaction persistence and included reactions in model context.
- Added IndexedDB cache for conversations and settings, plus a persistent-storage request.
- Added installable PWA manifest, service-worker app-shell/static-asset caching and an offline fallback page; sensitive API calls and AI streams are not cached.
- Added partial-answer checkpoints and continuation against the same assistant-message ID.
- Removed API keys from provider list responses; added a production shared-password gate.
- Added truthful free/paid/unknown pricing classification and expanded catalog request limits; no longer mark every model of a provider with a free tier as free.
- Fixed IDE delete/rename/upload/save feedback, responsive split layout, file media previews, ZIP/HTML download, and a warning before public cloud upload.
- Added the supplied vector brand mark as a local SVG asset.

## Not included / requires separate infrastructure or further implementation

- Projects/workspaces with knowledge RAG, branching, project memory, collaboration/sharing and trash lifecycle.
- Persistent two-hour detached jobs, durable multi-agent orchestration, shared sandbox/terminal lock service, and cloud VM/container execution.
- Exact credit billing when upstream providers do not return charge data.
- A verified, fully exhaustive registry of more than 20,000 models with official per-model prices and region/account eligibility.
- Full multi-user authentication, roles, account recovery, and per-user data isolation.
- Guaranteed permanent browser-only storage; browsers do not provide that guarantee.

These are intentionally not represented by simulated UI controls.
