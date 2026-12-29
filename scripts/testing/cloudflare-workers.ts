/**
 * Stands in for the `cloudflare:workers` module, which exists only inside the
 * Workers runtime. Unit tests assign the bindings they exercise.
 */
export const env: Record<string, unknown> = {};
