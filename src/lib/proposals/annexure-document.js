import { escapeHtml } from '@/lib/escape-html';

/**
 * HTML for the "Annexure – I" quotation print, one A4 page per proposal.
 * Every value is plain text and is escaped here.
 */

const STYLES = `
	@page { size: A4; margin: 0; }
	* { box-sizing: border-box; }
	body { margin: 0; font: 11pt/1.2 Helvetica, Arial, sans-serif; color: #000; }
	.sheet { margin: 15pt; border: 2pt solid #000; break-after: page; }
	.sheet:last-child { break-after: auto; }
	.header { display: flex; min-height: 70pt; border-bottom: 1pt solid #000; }
	.logo { width: 100pt; padding: 8pt; border-right: 1pt solid #000; display: grid; place-items: center; }
	.logo img { width: 80pt; height: 50pt; padding: 5pt; border: 1pt solid #64126d; object-fit: contain; }
	.header h1 { flex: 1; margin: auto; font-size: 16pt; text-align: center; text-decoration: underline; }
	table { width: 100%; border-collapse: collapse; table-layout: fixed; }
	td, th { padding: 6pt; border: 1pt solid #000; text-align: left; overflow-wrap: anywhere; }
	td:first-child, th:first-child { border-left: 0; }
	td:last-child, th:last-child { border-right: 0; }
	tr:first-child > * { border-top: 0; }
	th { font-size: 10pt; background: #f8f9fa; }
	tr { break-inside: avoid; }
	.center { text-align: center; }
	.right { text-align: right; }
	.words { display: flex; justify-content: space-between; padding: 8pt; border-bottom: 1pt solid #000; }
	.terms { margin-top: 8pt; padding: 10pt; border-block: 1pt solid #000; font-size: 10pt; line-height: 1.4; }
	.terms strong { font-size: 11pt; }
	.terms ul { margin: 6pt 0 0; padding-left: 12pt; }
	.signature { display: flex; min-height: 80pt; margin-top: 10pt; border-top: 1pt solid #000; break-inside: avoid; }
	.signature > div { width: 50%; padding: 10pt; }
	.signature > div:first-child { border-right: 1pt solid #000; }
	.signatory { margin-top: 40pt; }
	small { font-size: 9pt; }
`;

const ONES = [
	'',
	'One',
	'Two',
	'Three',
	'Four',
	'Five',
	'Six',
	'Seven',
	'Eight',
	'Nine',
	'Ten',
	'Eleven',
	'Twelve',
	'Thirteen',
	'Fourteen',
	'Fifteen',
	'Sixteen',
	'Seventeen',
	'Eighteen',
	'Nineteen',
];
const TENS = [
	'',
	'',
	'Twenty',
	'Thirty',
	'Forty',
	'Fifty',
	'Sixty',
	'Seventy',
	'Eighty',
	'Ninety',
];

function belowThousand(n) {
	if (n < 20) return ONES[n];
	if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
	return `${ONES[Math.floor(n / 100)]} Hundred ${belowThousand(n % 100)}`.trim();
}

/** Indian-system words for a whole number of rupees. */
export function numberToWords(amount) {
	if (amount === 0) return 'Zero';
	const crores = Math.floor(amount / 10_000_000);
	return [
		// Above 999 crore the crore count itself needs the lakh/thousand split.
		crores > 0 && `${numberToWords(crores)} Crore`,
		[Math.floor((amount % 10_000_000) / 100_000), 'Lakh'],
		[Math.floor((amount % 100_000) / 1000), 'Thousand'],
		[amount % 1000, ''],
	]
		.map((part) => {
			if (!Array.isArray(part)) return part;
			const [count, unit] = part;
			return count > 0 && `${belowThousand(count)} ${unit}`.trim();
		})
		.filter(Boolean)
		.join(' ');
}

function parseDeliverables(value) {
	if (typeof value !== 'string') return value;
	try {
		return JSON.parse(value);
	} catch {
		return null; // Free text, not an itemised list.
	}
}

function workItems(proposal) {
	const value = Number(proposal.proposal_value || proposal.value || 0);
	const deliverables = parseDeliverables(proposal.list_of_deliverables);
	if (Array.isArray(deliverables) && deliverables.length > 0) {
		const share = value / deliverables.length;
		return deliverables.map((item) => ({
			scope:
				typeof item === 'string'
					? item
					: item.description || item.name || 'Work Item',
			qty: item.quantity || 1,
			rate: Number(item.rate || share),
			amount: Number(item.amount || share),
		}));
	}
	return [
		{
			scope:
				proposal.description ||
				proposal.proposal_title ||
				'Services as per requirements',
			qty: 1,
			rate: value,
			amount: value,
		},
	];
}

function renderSheet(proposal, date, logoSrc) {
	const money = (amount) => amount.toLocaleString('en-IN');
	const items = workItems(proposal);
	const total = items.reduce((sum, item) => sum + item.amount, 0);
	return `<section class="sheet">
	<div class="header">
		<div class="logo"><img src="${escapeHtml(logoSrc)}" alt="Accent Techno Solutions"></div>
		<h1>ANNEXURE – I</h1>
	</div>
	<table>
		<tr><th>To,</th><td>${escapeHtml(proposal.client_name || proposal.client)}</td>
			<th>Quotation No.</th><td>${escapeHtml(proposal.proposal_id || proposal.id)}</td></tr>
		<tr><th></th><td></td><th>Date of Quotation</th><td>${escapeHtml(date)}</td></tr>
		<tr><th>Subject:</th><td colspan="3">${escapeHtml(proposal.proposal_title || proposal.title || 'Quotation')}</td></tr>
		<tr><th>Kind Attention:</th><td colspan="3">${escapeHtml(proposal.contact_name)}</td></tr>
	</table>
	<table>
		<colgroup><col style="width:10%"><col style="width:50%"><col style="width:10%"><col style="width:15%"><col style="width:15%"></colgroup>
		<tr><th class="center">Sr. No.</th><th>Scope of Work</th><th class="center">Qty</th><th class="right">Rate</th><th class="right">Amount (₹)</th></tr>
		${items
			.map(
				(item, index) =>
					`<tr><td class="center">${index + 1}</td><td>${escapeHtml(item.scope)}</td><td class="center">${escapeHtml(item.qty)}</td><td class="right">${money(item.rate)}</td><td class="right">${money(item.amount)}</td></tr>`
			)
			.join('')}
		<tr><th></th><th>Total</th><th></th><th></th><th class="right">${money(total)}</th></tr>
	</table>
	<div class="words">
		<div><strong>Amount in Words:</strong><br>${numberToWords(Math.floor(total))} Only</div>
		<div class="right">Grand Total<br><strong>₹ ${money(total)}</strong></div>
	</div>
	<div class="terms"><strong>Terms &amp; Conditions:</strong>
		<ul><li>Payment Terms: As per agreement</li><li>Delivery: As per schedule</li><li>Validity: 30 days from the date of quotation</li><li>GST: Extra as applicable</li></ul>
	</div>
	<div class="signature">
		<div><strong>Client Acceptance:</strong><br><small>Name &amp; Signature</small></div>
		<div class="right"><strong>For ACCENT TECHNO SOLUTIONS</strong>
			<div class="signatory"><strong>Authorized Signatory</strong><br>Director</div></div>
	</div>
</section>`;
}

export function renderAnnexureHtml(proposals, { date, logoSrc }) {
	return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLES}</style></head><body>${proposals
		.map((proposal) => renderSheet(proposal, date, logoSrc))
		.join('')}</body></html>`;
}
