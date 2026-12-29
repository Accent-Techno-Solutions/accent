/* eslint-disable @typescript-eslint/no-explicit-any */
import { buildReceiptHTML, type ReceiptData } from '@/utils/buildReceiptHTML';
import { renderPdf } from '@/lib/render-pdf';
import { NextRequest, NextResponse } from 'next/server';
import {
	ensurePermission,
	RESOURCES,
	PERMISSIONS,
} from '@/utils/api-permissions';

export const runtime = 'nodejs';

export async function POST(req: NextRequest): Promise<Response> {
	const authResult: any = await ensurePermission(
		req,
		RESOURCES.ADMIN,
		PERMISSIONS.READ
	);
	if (authResult instanceof Response) return authResult;
	if (!authResult.authorized) return authResult.response;

	const data: ReceiptData = await req.json();

	const viewport = {
		deviceScaleFactor: 1,
		hasTouch: false,
		height: 1080,
		isLandscape: true,
		isMobile: false,
		width: 1920,
	};

	const pdf = await renderPdf(buildReceiptHTML(data), {
		viewport,
		pdf: {
			format: 'A4',
			printBackground: true,
			margin: {
				top: '10mm',
				bottom: '10mm',
				left: '10mm',
				right: '10mm',
			},
		},
	});

	return new Response(pdf, {
		headers: {
			'Content-Type': 'application/pdf',
			'Content-Disposition': 'attachment; filename=receipt.pdf',
		},
	});
}
