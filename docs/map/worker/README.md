# worker/

**Scope:** the Cloudflare Worker entrypoint named `accent`.

[`worker/index.ts`](../../../worker/index.ts) handles both HTTP requests and
scheduled cron invocations. It wraps each request in
[`runInDbScope()`](../../../src/utils/request-scope.ts), so the app and proxy
MySQL pools live only for that request.

## Entry points

| Path                                          | Responsibility                                                                                                             |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [`worker/index.ts`](../../../worker/index.ts) | Delegates `fetch` to vinext's handler inside a database scope; runs the ticket-email route once a minute from `scheduled`. |

## Boundaries and decisions

- `fetch` opens one scope per request and closes it after the response body and
  tracked work finish. See [ADR-0043](../../adr/0043-cloudflare-workers-runtime.md).
- `scheduled` fires on the `* * * * *` trigger declared in
  [`cloudflare.config.ts`](../../../cloudflare.config.ts). It calls
  `/api/cron/ticket-emails` with `Authorization: Bearer <CRON_SECRET>` and
  returns immediately when `CRON_SECRET` is unset.
- The scheduled handler reuses the HTTP route so the Bearer check and batch
  limit stay in one place. A non-OK response throws, making the cron fail
  visibly.
- Bindings (`ASSETS`, `IMAGES`, `BROWSER`, `FILES`) and secrets come from
  `cloudflare.config.ts`; the app reads them through `cloudflare:workers`.

## Related context

- [Root configuration](../configuration.md) lists `cloudflare.config.ts` and
  `vite.config.ts`.
- [Request proxy and runtime](../src/runtime.md) owns admission and rate limits.
- [ADR-0014](../../adr/0014-unauthenticated-endpoint-allowlist.md) owns the
  cron endpoint's public-by-design boundary.
