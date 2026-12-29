import { env } from 'cloudflare:workers';

/**
 * Serves images stored by POST /api/uploads. Public by design (ADR-0014):
 * every stored object is a re-encoded PNG. next.config.ts adds the nosniff and
 * attachment headers for this path.
 */
export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ file: string }> }
) {
	const { file } = await params;
	const image = await env.FILES.get(`uploads/${file}`, 'stream');
	if (!image) return new Response('Not found', { status: 404 });
	return new Response(image, {
		headers: {
			'Content-Type': 'image/png',
			'Cache-Control': 'public, max-age=31536000, immutable',
		},
	});
}
