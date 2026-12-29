import { env } from 'cloudflare:workers';

/** Read a file from `public/`. Workers have no filesystem to read it from. */
export async function readPublicAsset(pathname: string): Promise<Buffer> {
	// The binding ignores the host, but Vite's dev server only accepts localhost.
	const response = await env.ASSETS.fetch(`http://localhost${pathname}`);
	if (!response.ok) {
		throw new Error(`Public asset ${pathname} returned ${response.status}`);
	}
	return Buffer.from(await response.arrayBuffer());
}

export async function accentLogoDataUri(): Promise<string> {
	const logo = await readPublicAsset('/accent-logo.png');
	return `data:image/png;base64,${logo.toString('base64')}`;
}
