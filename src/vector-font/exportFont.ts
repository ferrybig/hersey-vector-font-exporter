import type { Glyph } from '../state/types';
import { type FontOptions, outlinesToFont } from './outlinesToFont';

export type FontFormat = 'otf' | 'woff2';

export async function exportFont(
	glyphs: Glyph[],
	options: FontOptions,
	format: FontFormat,
): Promise<Uint8Array<ArrayBuffer>> {
	const font = outlinesToFont(glyphs, options);
	const otf = new Uint8Array(font.toArrayBuffer());
	if (format === 'otf') return otf;
	// The encoder is a large WebAssembly module: only load it when it is needed.
	const { compress } = await import('woff2-encoder');
	return new Uint8Array(await compress(otf));
}

const MIME_TYPES: Record<FontFormat, string> = {
	otf: 'font/otf',
	woff2: 'font/woff2',
};

export function downloadFont(
	data: Uint8Array<ArrayBuffer>,
	familyName: string,
	format: FontFormat,
) {
	const blob = new Blob([data], { type: MIME_TYPES[format] });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = `${familyName.replace(/[^\w-]+/g, '')}.${format}`;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Derives a family name from the example page that is open, such as font-futural.html. */
export function familyNameFromLocation(pathname: string): string {
	const match = /font-([^/]+)\.html$/.exec(pathname);
	if (!match) return 'Hershey';
	const name = match[1].replace(/_/g, ' ');
	return `Hershey ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}
