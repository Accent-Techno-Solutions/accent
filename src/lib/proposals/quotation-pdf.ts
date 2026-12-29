/**
 * Server-side PDF rendering for a stored Quotation revision.
 *
 * Kept separate from the HTTP route so the exact print pipeline can be
 * exercised without a session, and so the page itself never learns about
 * authentication, database connections or request state.
 */
import { accentLogoDataUri } from '@/lib/public-asset';
import { renderPdf } from '@/lib/render-pdf';
import { renderQuotationHtml } from '@/lib/proposals/quotation-document';
import type { QuotationContent } from '@/lib/proposals/quotation';

const VIEWPORT = {
	deviceScaleFactor: 1,
	hasTouch: false,
	height: 1080,
	isLandscape: false,
	isMobile: false,
	width: 816,
};

/**
 * Render one saved revision to a Letter PDF. The supplied content is the sole
 * source of the document: current Proposal fields never reach this pipeline.
 */
export async function renderQuotationPdf(
	content: QuotationContent,
	revisionNumber: number
): Promise<Uint8Array> {
	const html = renderQuotationHtml(content, {
		revisionNumber,
		draft: false,
		logoSrc: await accentLogoDataUri(),
	});

	return renderPdf(html, {
		viewport: VIEWPORT,
		images: 'required',
		pdf: {
			format: 'Letter',
			printBackground: true,
			preferCSSPageSize: true,
			displayHeaderFooter: false,
		},
	});
}
