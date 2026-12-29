import handler from 'vinext/server/fetch-handler';
import { runInDbScope } from '../src/utils/request-scope';

type HandlerArgs = Parameters<typeof handler.fetch>;
type Env = HandlerArgs[1];
type Context = NonNullable<HandlerArgs[2]>;

export default {
	fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
		return runInDbScope(ctx, () => handler.fetch(request, env, ctx));
	},

	// Runs the ticket-email worker through its own route, so the bearer check and
	// the batch limit stay in one place. Without CRON_SECRET, delivery is off.
	async scheduled(_controller: unknown, env: Env, ctx: Context): Promise<void> {
		const secret = process.env.CRON_SECRET;
		if (!secret) return;
		const request = new Request(
			'https://accent.internal/api/cron/ticket-emails',
			{ headers: { Authorization: `Bearer ${secret}` } }
		);
		const response = await runInDbScope(ctx, () =>
			handler.fetch(request, env, ctx)
		);
		const body = await response.text();
		if (!response.ok) {
			throw new Error(`ticket-email cron returned ${response.status}: ${body}`);
		}
	},
};
