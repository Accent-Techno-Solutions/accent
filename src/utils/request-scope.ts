import { AsyncLocalStorage } from 'node:async_hooks';
import type { Pool } from 'mysql2/promise';

/**
 * Per-request database state.
 *
 * The Workers runtime forbids one request from using a socket that another
 * request opened, so a MySQL pool cannot outlive its request there. The Worker
 * entry (worker/index.ts) opens one scope per request; plain Node scripts have
 * no scope and share a process-wide one.
 */
export interface DbScope {
	appPool: Pool | null;
	proxyPool: Pool | null;
	/** Database work in flight, including work the handler did not await. */
	pending: Set<Promise<unknown>>;
}

function createScope(): DbScope {
	return { appPool: null, proxyPool: null, pending: new Set() };
}

const storage = new AsyncLocalStorage<DbScope>();
const processScope = createScope();

export function getDbScope(): DbScope {
	return storage.getStore() ?? processScope;
}

/** Keep the request's pools open until `work` settles. Returns `work`. */
export function trackDbWork<T>(work: Promise<T>): Promise<T> {
	const { pending } = getDbScope();
	const settled = work.then(
		() => undefined,
		() => undefined
	);
	pending.add(settled);
	void settled.then(() => pending.delete(settled));
	return work;
}

async function closeScope(scope: DbScope): Promise<void> {
	// Un-awaited work (activity logging, bucket sweeps) may start another query
	// as soon as its previous one settles, so re-check after a macrotask.
	do {
		await Promise.all(scope.pending);
		await new Promise((resolve) => setTimeout(resolve, 0));
	} while (scope.pending.size > 0);
	await Promise.all([scope.appPool?.end(), scope.proxyPool?.end()]);
}

/**
 * Run one request in its own scope. The pools close after the response body
 * has been sent, because a streamed page can still query while it renders.
 */
export async function runInDbScope(
	ctx: { waitUntil(promise: Promise<unknown>): void },
	handle: () => Promise<Response>
): Promise<Response> {
	const scope = createScope();
	const response = await storage.run(scope, handle);
	if (!response.body) {
		ctx.waitUntil(closeScope(scope));
		return response;
	}
	const { readable, writable } = new TransformStream();
	// A client that disconnects rejects the pipe; the pools still have to close.
	ctx.waitUntil(
		response.body
			.pipeTo(writable)
			.catch(() => undefined)
			.then(() => closeScope(scope))
	);
	return new Response(readable, response);
}
