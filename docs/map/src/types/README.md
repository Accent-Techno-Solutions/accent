# src/types/

**Scope:** shared TypeScript declarations: admin form and list contracts, plus Cloudflare Worker binding types.

These files have no runtime behavior. They describe shapes consumed by browser code and by the TypeScript compiler.

## Files

| File                                                                       | Current role                                                                                     | Main consumers                                                                                                                                                                                                     |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`admin.ts`](../../../../src/types/admin.ts)                               | Form fields, table columns, stats, modal props, and list-response contracts for admin resources. | [`ResourceFormModal.tsx`](../../../../src/components/admin/ResourceFormModal.tsx), its autofill/search hooks, and admin pages such as [`payment-entry/page.tsx`](../../../../src/app/admin/payment-entry/page.tsx) |
| [`cloudflare-workers.d.ts`](../../../../src/types/cloudflare-workers.d.ts) | Ambient declaration for `cloudflare:workers` bindings.                                           | [`src/lib/render-pdf.ts`](../../../../src/lib/render-pdf.ts), [`src/lib/public-asset.ts`](../../../../src/lib/public-asset.ts), [`src/app/api/uploads/route.js`](../../../../src/app/api/uploads/route.js)         |

## Admin contracts

`admin.ts` is the shared language of the generic admin form and the pages that configure it.

- `FormField` drives labels, input types, validation hints, options, autofill behavior, searchable selects, dependent fields, and computed or derived values.
- `ResourceFormModalProps` connects a page's endpoint, default values, Zod schema, field list, and optional vendor, employee, or company list endpoints to the shared modal.
- `ApiListResponse`, `Pagination`, and the company, vendor, and employee list types describe common list payloads.
- `Column` and `StatsConfig` describe table and summary presentation.

The types are permissive by design. Many records use `[key: string]: unknown`, and `ApiListResponse` marks only `success` and `data` as required.
Runtime validation belongs to the page's Zod schema and the route handler, not to these interfaces.
`ResourceFormModal.tsx` passes `zodSchema` as `z.ZodTypeAny` and performs the actual parse.

Fourteen source files import from `@/types/admin`.
Search those imports before changing a shared field, because the same interface reaches unrelated admin pages and the autofill hooks.

## Cloudflare Workers augmentation

`cloudflare-workers.d.ts` declares the module `cloudflare:workers` and its
`env` bindings: `ASSETS`, `BROWSER`, `IMAGES`, and `FILES`.
The generated `.cloudflare/types` file is not used here because it replaces the
DOM globals that client code is checked against.
Passwords use `bcryptjs`, whose bundled types need no ambient declaration.

Add a binding signature here when code calls a new method on an existing binding.
Declare new bindings in `cloudflare.config.ts` as well.

## Boundaries and traps

- `cloudflare-workers.d.ts` is global ambient material. Do not import it, and do not add runtime code to it.
- Admin interfaces are a UI contract, not proof of the server response. A handler can omit optional fields or return a different shape.
- `FormField.type` is a closed union. Adding a new input type requires a branch in the shared modal and its field renderers.
- `ResourceFormModalProps` couples these declarations to React, Zod, and admin form behavior. Keep server-only domain types in `src/lib` or `src/server`.
- [`tsconfig.json`](../../../../tsconfig.json) enables `strict` but sets `noImplicitAny: false` and includes JavaScript. Tests are excluded from the project include list.
- The declarations describe intent at compile time; they do not enforce permissions, required database values, or API validation.

## Related context

- [New files and implementation](../../../../CODING_STANDARDS.md#new-files-and-implementation) owns the strict TypeScript requirement.
- [Client data and forms](../../../standards/frontend.md#client-data-and-forms) owns the API-client and admin-form conventions.
- [`ResourceFormModal.tsx`](../../../../src/components/admin/ResourceFormModal.tsx) is the runtime owner of the form contract.
- [`cloudflare.config.ts`](../../../../cloudflare.config.ts) declares the bindings that the ambient types describe.
