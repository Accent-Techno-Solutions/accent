/**
 * The bindings declared in cloudflare.config.ts, typed for the calls the app
 * makes. The generated `.cloudflare/types` file is not used: it replaces the DOM
 * globals (Request, Response, fetch) that the client code is checked against.
 */
declare module 'cloudflare:workers' {
	interface ImageResult {
		response(): Response;
	}
	interface ImagePipeline {
		transform(options: {
			width: number;
			height: number;
			fit: 'scale-down';
		}): ImagePipeline;
		output(options: { format: 'image/png' }): Promise<ImageResult>;
	}

	export const env: {
		ASSETS: { fetch(url: string): Promise<Response> };
		BROWSER: { fetch: typeof fetch };
		IMAGES: {
			/** SVG input reports no dimensions. */
			info(
				image: ReadableStream
			): Promise<{ format: string; width?: number; height?: number }>;
			input(image: ReadableStream): ImagePipeline;
		};
		FILES: {
			get(key: string, type: 'stream'): Promise<ReadableStream | null>;
			put(key: string, value: ArrayBuffer): Promise<void>;
			delete(key: string): Promise<void>;
		};
	};
}
