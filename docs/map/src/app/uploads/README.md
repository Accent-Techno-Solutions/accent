# src/app/uploads/

**Scope:** public serving of uploaded PNG images stored in the `FILES` KV binding.

[`[file]/route.ts`](../../../../../src/app/uploads/%5Bfile%5D/route.ts) reads
`uploads/<file>` from `env.FILES` and returns the stream as `image/png` with a
long-lived immutable cache header. A missing key returns 404.

## Boundaries and decisions

- This path is public by design (ADR-0014); the `FILES` KV binding holds only
  PNGs re-encoded by `src/app/api/uploads/route.js` through the `IMAGES`
  binding.
- `next.config.ts` adds `X-Content-Type-Options: nosniff` and
  `Content-Disposition: attachment` to `/uploads/:path*` so direct navigation
  downloads the file instead of rendering it inline.
- Workers have no local `public/uploads/` directory. Uploads do not write to
  `public/` or to the filesystem.

## Related context

- [Upload and document API map](../api/documents.md) owns upload validation and
  storage names.
- [ADR-0043](../../../../adr/0043-cloudflare-workers-runtime.md) owns the KV
  and Images bindings.
- [Security rules](../../../../standards/security.md) own the upload boundary.
