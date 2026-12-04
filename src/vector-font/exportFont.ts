import type { Glyph } from '../state/types';
import { buildVariableFont, type VariableFontOptions } from './variableFont';

/**
 * Builds the variable font, with every weight from Thin to Black, as a WOFF2 file: kerned, or
 * monospaced if the options ask for it.
 */
export async function exportFont(
	glyphs: Glyph[],
	options: VariableFontOptions,
): Promise<Uint8Array<ArrayBuffer>> {
	const ttf = buildVariableFont(glyphs, options);
	// The encoder is a large WebAssembly module: only load it when it is needed.
	const { compress } = await import('woff2-encoder');
	return new Uint8Array(await compress(ttf));
}

/** A family name as a file name, such as HersheyFutural. */
export function fileStem(familyName: string): string {
	return familyName.replace(/[^\w-]+/g, '') || 'Hershey';
}

/** The file name for a family, with the axis in brackets as variable fonts are usually named. */
export function fontFileName(familyName: string): string {
	return `${fileStem(familyName)}[wght].woff2`;
}

export function downloadFile(data: Uint8Array<ArrayBuffer>, fileName: string, type: string) {
	const blob = new Blob([data], { type });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = fileName;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}
