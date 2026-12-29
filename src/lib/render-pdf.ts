import { env } from 'cloudflare:workers';
import puppeteer, {
	type PDFOptions,
	type Viewport,
} from '@cloudflare/puppeteer';
import { blockNonLocalRequests } from '@/lib/pdf-request-guard';

const FONTS_READY = 'document.fonts.ready.then(() => true)';
const IMAGES_READY =
	'Array.from(document.images).every((image) => image.complete && image.naturalWidth > 0)';

interface RenderPdfOptions {
	viewport: Viewport;
	/** `required` fails the render when an image never loads. */
	images?: 'required' | 'best-effort';
	pdf: PDFOptions;
}

/** Print HTML to a PDF in Cloudflare Browser Run. */
export async function renderPdf(
	html: string,
	{ viewport, images, pdf }: RenderPdfOptions
): Promise<Uint8Array<ArrayBuffer>> {
	const browser = await puppeteer.launch(env.BROWSER);
	try {
		const page = await browser.newPage();
		await page.setViewport(viewport);
		await page.emulateMediaType('print');
		await blockNonLocalRequests(page);
		await page.setContent(html, { waitUntil: 'load' });
		await page.evaluate(FONTS_READY);
		if (images) {
			const loaded = page.waitForFunction(IMAGES_READY, { timeout: 5000 });
			await (images === 'required'
				? loaded
				: loaded.catch(() =>
						console.warn('[pdf] image wait timed out; continuing')
					));
		}
		return new Uint8Array(await page.pdf(pdf));
	} finally {
		await browser
			.close()
			.catch((error) => console.error('[pdf] browser close failed:', error));
	}
}
