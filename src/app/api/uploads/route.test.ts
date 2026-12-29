import { describe, it, expect, vi, beforeEach } from 'vitest';
import { env } from 'cloudflare:workers';

// Hoisted so the mock factory below can reference it (vitest requires
// `mock*`-prefixed names inside vi.mock factories).
const mocks = vi.hoisted(() => ({
	ensurePermission: vi
		.fn()
		.mockResolvedValue({ authorized: true, user: { id: 1 } }),
}));

vi.mock('@/utils/api-permissions', () => ({
	ensurePermission: mocks.ensurePermission,
	RESOURCES: { PROJECTS: 'projects' },
	PERMISSIONS: { UPDATE: 'update' },
}));

const RASTERIZED = new TextEncoder().encode('re-encoded-png').buffer;
const info = vi.fn();
const put = vi.fn();
Object.assign(env, {
	IMAGES: {
		info,
		input: () => ({
			transform: () => ({
				output: async () => ({ response: () => new Response(RASTERIZED) }),
			}),
		}),
	},
	FILES: { put },
});

// Route handler must load after vi.mock registration (repo test convention —
// module-loading boundary, not a runtime-selected specifier).
const { POST } = await import('@/app/api/uploads/route');

const EVIL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" onload="fetch('/api/users/reset-password',{method:'POST'})"><script>alert(1)</script></svg>`;

function createRequest(body: unknown) {
	return {
		url: 'http://localhost/api/uploads',
		method: 'POST',
		headers: new Headers({ 'Content-Type': 'application/json' }),
		json: () => Promise.resolve(body),
	};
}

describe('POST /api/uploads — SEC-02: uploads are re-encoded, never persisted verbatim', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		info.mockResolvedValue({ format: 'image/jpeg', width: 800, height: 600 });
	});

	it('rejects callers without projects:update', async () => {
		mocks.ensurePermission.mockResolvedValueOnce({
			authorized: false,
			response: new Response('denied', { status: 403 }),
		});
		const res = await POST(
			createRequest({
				filename: 'evil.svg',
				b64: Buffer.from(EVIL_SVG).toString('base64'),
			})
		);
		expect(res.status).toBe(403);
		expect(put).not.toHaveBeenCalled();
	});

	it.each([
		['a script-bearing SVG', { format: 'image/svg+xml' }],
		[
			'an image above the pixel cap',
			{ format: 'image/png', width: 10_000, height: 4_001 },
		],
	])('rejects %s with 400 and stores nothing', async (_name, metadata) => {
		info.mockResolvedValueOnce(metadata);
		const res = await POST(
			createRequest({
				filename: 'evil.svg',
				b64: Buffer.from(EVIL_SVG).toString('base64'),
			})
		);
		expect(res.status).toBe(400);
		expect(put).not.toHaveBeenCalled();
	});

	it('rejects non-raster payloads with 400 and writes nothing', async () => {
		info.mockRejectedValueOnce(new Error('unsupported image format'));
		const res = await POST(
			createRequest({
				filename: 'page.html',
				b64: Buffer.from('<html><body>hi</body></html>').toString('base64'),
			})
		);
		expect(res.status).toBe(400);
		const body = await res.json();
		expect(body.success).toBe(false);
		expect(put).not.toHaveBeenCalled();
	});

	it('writes main PNG and thumbnail for a raster upload', async () => {
		const res = await POST(
			createRequest({
				filename: 'photo.jpg',
				b64: Buffer.from('jpegbytes').toString('base64'),
			})
		);
		expect(res.status).toBe(200);
		const body = await res.json();
		expect(body.data.fileUrl).toMatch(/^\/uploads\/\d+_photo\.png$/);
		expect(body.data.thumbUrl).toMatch(/^\/uploads\/\d+_photo-thumb\.png$/);
		// Only re-encoded bytes are stored, under the names the URLs point to.
		expect(put.mock.calls).toEqual([
			[body.data.fileUrl.slice(1), RASTERIZED],
			[body.data.thumbUrl.slice(1), RASTERIZED],
		]);
	});
});
