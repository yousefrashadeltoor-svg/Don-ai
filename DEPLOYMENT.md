# Deployment notes

- Framework: Next.js application deployed from the repository root.
- Runtime: Node.js 22.x.
- Vercel production functions: Frankfurt (`fra1`).
- Required Vercel secret: `DON_APP_PASSWORD` (production, preview, development).
- Required server-only database secret: `DATABASE_URL` (Supabase PostgreSQL transaction-pooler URI). Never place database credentials in browser code or commit them to this repository.
- Supabase project: `don-ai` in Frankfurt. The six application tables are provisioned with row-level security enabled.
- PWA branding: `public/joseph-logo.svg`; service-worker cache version is updated when the offline shell changes.

The application’s offline cache covers the static app shell and local browser snapshots. API calls, AI provider requests, web search, cloud sync and remote coding operations still require a network connection. Vercel function storage is not a durable background worker or persistent workspace volume.
