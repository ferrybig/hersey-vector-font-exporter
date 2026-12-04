import type { Glyph } from '../state/types';

/**
 * Splits the text of a .jhf file into one string per glyph. The format hard-wraps long glyphs at
 * 72 characters, so a line belongs to the previous glyph until that glyph has all its vertices.
 */
export function splitJhf(text: string): string[] {
	const glyphs: string[] = [];
	for (const line of text.split(/\r?\n/)) {
		if (line.trim() === '') continue;
		const last = glyphs.length > 0 ? glyphs[glyphs.length - 1] : null;
		if (last !== null && last.length < expectedLength(last)) {
			glyphs[glyphs.length - 1] = last + line;
		} else {
			glyphs.push(line);
		}
	}
	return glyphs;
}

function expectedLength(glyph: string): number {
	const vertices = parseInt(glyph.substring(5, 8).trim(), 10);
	// 5 id chars, 3 count chars, then pairs: the first pair is the left and right bearing.
	return Number.isNaN(vertices) ? 0 : 8 + vertices * 2;
}

/**
 * Pairs glyph data with characters. Without a character list, a font that starts with an empty
 * glyph is taken to be in ASCII order from the space (32) up to the tilde (126), as most of the
 * distributed Hershey fonts are.
 */
export function jhfToGlyphs(text: string, characters?: string[]): Glyph[] {
	const values = splitJhf(text);
	// A glyph with a vertex count of 1 has only its bearings: an empty glyph.
	const asciiOrder =
		!characters && values.length > 0 && parseInt(values[0].substring(5, 8), 10) === 1;
	return values.map((value, i) => ({
		value,
		character: characters
			? (characters[i] ?? '')
			: asciiOrder && i < 95
				? String.fromCharCode(32 + i)
				: '',
	}));
}

/** The family name for a font file or example page, such as futural.jhf or font-futural.html. */
export function familyNameFromFile(filename: string): string {
	const base = filename
		.replace(/^.*[/\\]/, '')
		.replace(/^font-/, '')
		.replace(/\.(jhf|html)$/i, '')
		.replace(/[_-]+/g, ' ')
		.trim();
	if (!base || base === 'index') return 'Hershey';
	return `Hershey ${base.charAt(0).toUpperCase()}${base.slice(1)}`;
}
