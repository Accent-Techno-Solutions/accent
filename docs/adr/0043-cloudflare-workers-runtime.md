# Accent runs on Cloudflare Workers through vinext and cf

**Status: accepted (2026-12-29).**

We decided to run the Next.js application as a Cloudflare Worker named `accent`.
`vite.config.ts` mounts vinext with the Cloudflare Vite plugin, and
`worker/index.ts` is the Worker entrypoint. The `cf` CLI builds, runs locally,
and deploys the Worker using `cloudflare.config.ts`. `pnpm run dev` runs
`cf dev` on port 3000; `pnpm run build` runs `cf build`; `pnpm run start`
previews the built Worker; `pnpm run deploy` deploys it. `pnpm run typecheck`
runs `tsc --noEmit`, because `cf build` does not type-check.

## Database pools

The Workers runtime forbids one request from using a socket that another
request opened. A MySQL pool therefore cannot outlive its request.
`src/utils/request-scope.ts` opens an app pool and a proxy pool for each
request through `runInDbScope()`. Plain Node scripts have no request scope and
share a process-wide pool.

`worker/index.ts` closes each scope after the response body has been sent and
all tracked database work has settled. `ctx.waitUntil` keeps the scope alive
for streamed responses and un-awaited work such as activity logging.

We connect directly to MariaDB over TCP. We did not use Hyperdrive: it does
not provide protocol-level prepared statements, and the application uses
`execute` throughout.

## Browser, assets, and files

`src/lib/render-pdf.ts` is the single PDF helper. It launches Cloudflare
Browser Run through `@cloudflare/puppeteer` with the `BROWSER` binding, and
replaces the former Puppeteer and `@sparticuz/chromium` split. Route-specific
`maxDuration` and local Chromium launch arguments are gone.

`src/lib/public-asset.ts` reads `public/` files through the `ASSETS` binding,
because Workers have no local filesystem. `src/app/uploads/[file]/route.ts`
serves uploaded images from the `FILES` KV binding under `uploads/*`. The
`IMAGES` binding re-encodes accepted raster images to PNG in
`src/app/api/uploads/route.js`; SVG is rejected with 400. Private documents
live in `FILES` under `documents/*`.

The minute ticket-email cron is a Workers scheduled trigger declared in
`cloudflare.config.ts`. `worker/index.ts` calls `/api/cron/ticket-emails` with
the Bearer `CRON_SECRET` and does nothing when that secret is unset. The
platform-set client IP header is `cf-connecting-ip`.

## Consequences

- Connection count grows with concurrent requests, because every request has
  its own app and proxy pools. Pool limits must account for peak concurrency.
- Per-request scopes end when the response body and tracked work finish.
  `dbConnect()` and `query()` register their own work. A connection that is
  never released keeps its request open until the runtime cancels it.
- vinext is newer than OpenNext and Next itself. Expect framework upgrades to
  require checking vinext compatibility before upgrading Next.
- `cf build` does not type-check; `pnpm run typecheck` stays a separate step.
- Browser tests run the production bundle through `vite preview`. The Leads
  harness runs `vite dev`. Both use a loopback port, and there is no
  `.next` directory or dev lock. `NODE_ENV` must not be set in `.env`.
