import path from 'node:path';
import { env } from 'cloudflare:workers';
import {
	MAX_FILE_SIZE,
	MAX_REQUEST_BYTES,
	estimateBase64DecodedBytes,
} from '@/lib/upload-validation';
import {
	ensurePermission,
	RESOURCES,
	PERMISSIONS,
} from '@/utils/api-permissions';

// SEC-02: refuse images above ~40 megapixels before they are decoded.
const MAX_DECODED_PIXELS = 40_000_000;

/** Re-encode an image as a PNG that fits inside a square of `size` pixels. */
async function toPng(bytes, size) {
	const result = await env.IMAGES.input(new Blob([bytes]).stream())
		.transform({ width: size, height: size, fit: 'scale-down' })
		.output({ format: 'image/png' });
	return result.response().arrayBuffer();
}

export async function POST(request) {
	// RBAC check - require at least projects:update for uploading files
	const authResult = await ensurePermission(
		request,
		RESOURCES.PROJECTS,
		PERMISSIONS.UPDATE
	);
	if (authResult instanceof Response) return authResult;
	if (!authResult.authorized) return authResult.response;

	// C2: reject oversized requests on the declared length — before the JSON
	// body is parsed, let alone decoded. A 20MB file is ~27MB of base64, so
	// anything above that ceiling cannot decode to an accepted file.
	const declaredLength = Number(request.headers.get('content-length'));
	if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
		return Response.json(
			{ success: false, error: 'File size exceeds 20MB limit' },
			{ status: 413 }
		);
	}

	try {
		const data = await request.json();
		const { filename, b64 } = data;
		if (!filename || !b64) {
			return Response.json(
				{ success: false, error: 'filename and b64 data required' },
				{ status: 400 }
			);
		}

		// sanitize filename (allow only alphanum, dot, underscore, hyphen)
		const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
		const timestamp = Date.now();

		// decode base64 (strip data: prefix if present)
		const cleaned = b64.replace(/^data:.*;base64,/, '');

		// C2: cap the decoded size from the string length before Buffer.from
		// allocates the buffer (incl. chunked bodies without Content-Length).
		if (estimateBase64DecodedBytes(cleaned) > MAX_FILE_SIZE) {
			return Response.json(
				{ success: false, error: 'File size exceeds 20MB limit' },
				{ status: 413 }
			);
		}

		const buf = Buffer.from(cleaned, 'base64');

		// SEC-02: never persist raw upload bytes. Cloudflare Images re-encodes
		// every upload to a fresh PNG, so no scriptable content (SVG, HTML, JS,
		// polyglots) is ever stored. Images passes SVG through without
		// rasterizing it and reports no dimensions for it, so SVG is rejected
		// with everything else that is not a decodable raster image.
		let png;
		try {
			const { width, height } = await env.IMAGES.info(new Blob([buf]).stream());
			if (!(width * height <= MAX_DECODED_PIXELS)) {
				throw new Error('not a raster image, or too large');
			}
			png = await toPng(buf, 1200);
		} catch {
			return Response.json(
				{
					success: false,
					error:
						'Uploaded data is not a supported image (unrecognized format, corrupt data, or image too large)',
				},
				{ status: 400 }
			);
		}

		const base = safeName.replace(/\.[^.]+$/, '');
		const finalName = `${timestamp}_${base}.png`;
		const thumbName = `${timestamp}_${base}-thumb.png`;
		await Promise.all([
			env.FILES.put(`uploads/${finalName}`, png),
			env.FILES.put(`uploads/${thumbName}`, await toPng(png, 256)),
		]);

		const fileUrl = `/uploads/${finalName}`;
		const thumbUrl = `/uploads/${thumbName}`;
		return Response.json({
			success: true,
			data: { fileUrl, filename: finalName, thumbUrl },
		});
	} catch (error) {
		console.error('Upload error:', error);
		return Response.json(
			{ success: false, error: 'Failed to upload' },
			{ status: 500 }
		);
	}
}
