import path from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import { imagesOptimizer } from '@vinext/cloudflare/images/images-optimizer';
import vinext from 'vinext';
import { defineConfig } from 'vite';

export default defineConfig({
	resolve: {
		alias: { '@': path.resolve(import.meta.dirname, 'src') },
	},
	plugins: [
		vinext({ images: { optimizer: imagesOptimizer() } }),
		cloudflare({
			viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
		}),
	],
});
