import { NextResponse } from 'next/server';
import { dbConnect } from '@/utils/database';
import { accentLogoDataUri } from '@/lib/public-asset';
import { renderAnnexureHtml } from '@/lib/proposals/annexure-document';
import { renderPdf } from '@/lib/render-pdf';
import {
	ensurePermission,
	RESOURCES,
	PERMISSIONS,
} from '@/utils/api-permissions';

export const runtime = 'nodejs';

export async function GET(request) {
	// RBAC check
	const authResult = await ensurePermission(
		request,
		RESOURCES.PROPOSALS,
		PERMISSIONS.READ
	);
	if (authResult instanceof Response) return authResult;
	if (!authResult.authorized) return authResult.response;

	let pool;
	try {
		const url = new URL(request.url);
		const id = url.searchParams.get('id');
		const exportAll = url.searchParams.get('all') === 'true';

		console.log('PDF Generation request - ID:', id, 'All:', exportAll);

		pool = await dbConnect();
		let proposals = [];

		if (exportAll) {
			// Fetch all proposals
			const [rows] = await pool.execute(
				'SELECT * FROM proposals WHERE isDelete = 0 ORDER BY created_at DESC'
			);
			proposals = rows;
			console.log(`Exporting all proposals: ${proposals.length} total`);
		} else {
			if (!id) {
				return NextResponse.json(
					{ error: 'Proposal ID is required' },
					{ status: 400 }
				);
			}

			const [rows] = await pool.execute(
				'SELECT * FROM proposals WHERE id = ? AND isDelete = 0 LIMIT 1',
				[id]
			);

			if (!rows || rows.length === 0) {
				return NextResponse.json(
					{ error: 'Proposal not found' },
					{ status: 404 }
				);
			}

			proposals = [rows[0]];
			console.log(
				'Found proposal:',
				proposals[0].proposal_title || proposals[0].title
			);
		}

		const html = renderAnnexureHtml(proposals, {
			date: new Date().toLocaleDateString('en-GB'),
			logoSrc: await accentLogoDataUri(),
		});
		const pdfBytes = await renderPdf(html, {
			viewport: { width: 794, height: 1123 },
			pdf: { format: 'A4', printBackground: true, preferCSSPageSize: true },
		});

		const filename = exportAll
			? `all_proposals_${new Date().toISOString().split('T')[0]}.pdf`
			: `quotation_${proposals[0].proposal_id || proposals[0].id}_${new Date().toISOString().split('T')[0]}.pdf`;

		return new NextResponse(pdfBytes, {
			headers: {
				'Content-Type': 'application/pdf',
				'Content-Disposition': `attachment; filename="${filename}"`,
			},
		});
	} catch (error) {
		console.error('PDF generation error:', error);
		return NextResponse.json(
			{
				error: 'Failed to generate PDF',
				message: error.message,
				stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
			},
			{ status: 500 }
		);
	} finally {
		if (pool) pool.release();
	}
}
