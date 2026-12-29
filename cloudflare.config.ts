import { bindings, defineConfig, defineWorker, triggers } from 'cf/config';

export default defineConfig(({ mode }) => ({
	worker: defineWorker({
		name: 'accent',
		entrypoint: './worker/index.ts',
		compatibilityDate: '2026-12-29',
		assets: {
			htmlHandling: 'none',
			notFoundHandling: 'none',
			// Every request except build output passes through src/proxy.ts.
			runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
		},
		observability: { enabled: true },
		triggers: [triggers.scheduled({ schedule: '* * * * *' })],
		env: {
			ASSETS: bindings.assets(),
			IMAGES: bindings.images(),
			BROWSER: bindings.browser(),
			// Uploaded images (uploads/*) and private documents (documents/*).
			FILES: bindings.kv({ id: '9fcddf7640a34e5ca9f1528434432c58' }),

			DB_HOST: bindings.secret(),
			DB_PORT: bindings.secret(),
			SMARTOFFICE_WEBHOOK_SECRET: bindings.secret(),
			// The app picks its credential block from NODE_ENV, which the build sets.
			...(mode === 'development'
				? {
						DEV_DB_NAME: bindings.secret(),
						DEV_DB_USER: bindings.secret(),
						DEV_DB_PASSWORD: bindings.secret(),
					}
				: {
						PROD_DB_NAME: bindings.secret(),
						PROD_DB_USER: bindings.secret(),
						PROD_DB_PASSWORD: bindings.secret(),
					}),
			// Optional secrets are set on the Worker and left undeclared, because a
			// declared secret without a value fails the deploy: CRON_SECRET,
			// RESEND_API_KEY, RESEND_FROM_EMAIL, TICKET_APP_ORIGIN, DB_SSL_MODE.
		},
	}),
}));
