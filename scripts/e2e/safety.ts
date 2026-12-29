import { createServer } from 'node:net';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import {
	connectServer,
	resolveSafetyTarget,
	type Connection,
	type ResolvedSafety,
} from '../leads-integration/support.ts';
import { deriveE2EDatabaseName, parseDatabaseVersion } from './contracts.ts';

function fail(message: string): never {
	throw new Error(`[e2e] ${message}`);
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * Reuse the leads safety resolver, then swap in a per-invocation database name.
 * The returned `serverEnv` pins every app and migration environment.
 */
export function resolveE2ETarget(
	env: NodeJS.ProcessEnv,
	runId: string
): ResolvedSafety {
	let base: ResolvedSafety;
	try {
		base = resolveSafetyTarget(env);
	} catch (error) {
		fail(errorMessage(error));
	}
	const databaseName = deriveE2EDatabaseName(base.name, runId);
	try {
		return resolveSafetyTarget({ ...env, INTEGRATION_DB_NAME: databaseName });
	} catch (error) {
		fail(errorMessage(error));
	}
}

/** Production runs MariaDB 10.11.15; refuse MySQL or another MariaDB line. */
export async function assertSupportedDatabase(
	target: ResolvedSafety
): Promise<void> {
	const connection: Connection = await connectServer(target);
	try {
		const [rows] = await connection.execute('SELECT VERSION() AS version', []);
		const version = String(rows[0]?.version ?? '');
		parseDatabaseVersion(version);
	} finally {
		await connection.end();
	}
}

function assertPortNumber(value: string | number, label: string): number {
	const port = Number(value);
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		fail(`${label} must be a TCP port, got ${JSON.stringify(value)}.`);
	}
	return port;
}

function canBindLoopback(port: number): Promise<boolean> {
	const server = createServer();
	const { promise, resolve, reject } = Promise.withResolvers<boolean>();
	server.once('error', (error: NodeJS.ErrnoException) => {
		if (error.code === 'EADDRINUSE' || error.code === 'EACCES') {
			resolve(false);
			return;
		}
		reject(error);
	});
	server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
		server.close(() => resolve(true));
	});
	return promise;
}

/**
 * An explicit E2E_PORT is checked and refused when another process owns it.
 * Without one, ask the OS for a loopback port and release it for Next.
 */
export async function chooseAppPort(preferred?: string): Promise<number> {
	if (preferred) {
		const port = assertPortNumber(preferred, 'E2E_PORT');
		if (!(await canBindLoopback(port))) {
			fail(
				`E2E_PORT ${port} is already in use by an unowned process. ` +
					`Stop it or unset E2E_PORT instead of attaching the harness to it.`
			);
		}
		return port;
	}
	const server = createServer();
	const { promise, resolve, reject } = Promise.withResolvers<number>();
	server.once('error', reject);
	server.listen({ port: 0, host: '127.0.0.1' }, () => {
		const address = server.address();
		if (address === null || typeof address === 'string') {
			server.close();
			fail('could not allocate a loopback port.');
			return;
		}
		const port = address.port;
		server.close(() => resolve(port));
	});
	return promise;
}
