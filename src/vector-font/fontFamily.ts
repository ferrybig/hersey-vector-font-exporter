import type { Glyph } from '../state/types';
import { characterCodePoint, formatCodePoint } from './characters';
import { exportFont, fontFileName } from './exportFont';
import type { Spacing } from './variableFont';
import { MAX_WEIGHT, MIN_WEIGHT } from './weight';

/**
 * A family of fonts for the web: several Hershey fonts that together cover more characters,
 * such as Roman Simplex with Greek and Cyrillic. Each font becomes its own file holding only the
 * characters the fonts before it lack, and the CSS declares them all under one family name, each
 * with a unicode-range. The browser picks the file for each character and downloads only the
 * files a page uses. Every font keeps its own metrics and kerning, which merging into one file
 * would have to reconcile.
 */

export interface FamilyMember {
	familyName: string;
	glyphs: Glyph[];
}

export interface ExportedFile {
	familyName: string;
	fileName: string;
	data: Uint8Array<ArrayBuffer>;
	codePoints: number[];
}

/**
 * The glyphs each member contributes: those for characters no earlier member has. The first
 * member is the main font; the order of the others decides who wins a character they share.
 */
export function assignCharacters(members: FamilyMember[]): Glyph[][] {
	const covered = new Set<number>();
	return members.map((member) =>
		member.glyphs.filter((glyph) => {
			const codePoint = characterCodePoint(glyph.character);
			if (codePoint === undefined || covered.has(codePoint)) return false;
			covered.add(codePoint);
			return true;
		}),
	);
}

/** Builds a WOFF2 file per member that adds characters; members that add none are left out. */
export async function exportFamily(
	members: FamilyMember[],
	spacing: Spacing,
): Promise<ExportedFile[]> {
	const assigned = assignCharacters(members);
	const files: ExportedFile[] = [];
	for (let i = 0; i < members.length; i++) {
		if (assigned[i].length === 0 && i > 0) continue;
		const { familyName } = members[i];
		files.push({
			familyName,
			fileName: fontFileName(familyName),
			data: await exportFont(assigned[i], { familyName, spacing }),
			codePoints: assigned[i].flatMap((g) => characterCodePoint(g.character) ?? []),
		});
	}
	return files;
}

/** Code points as a CSS unicode-range: runs become ranges, such as U+20-7E, U+391-3A9. */
export function unicodeRange(codePoints: number[]): string {
	const sorted = [...new Set(codePoints)].sort((a, b) => a - b);
	const parts: string[] = [];
	const hex = (cp: number) => formatCodePoint(cp).replace(/^U\+0*(?=.)/, '');
	for (let i = 0; i < sorted.length; i++) {
		const start = sorted[i];
		while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
		parts.push(start === sorted[i] ? `U+${hex(start)}` : `U+${hex(start)}-${hex(sorted[i])}`);
	}
	return parts.join(', ');
}

/** A CSS string literal. */
export function cssString(text: string): string {
	return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** The CSS for a family: one @font-face per file, then a rule that uses the family. */
export function familyCss(
	familyName: string,
	files: { fileName: string; codePoints: number[] }[],
	spacing: Spacing,
	weight: number,
): string {
	const faces = files.map(
		(file) => `@font-face {
	font-family: ${cssString(familyName)};
	src: url(${cssString(file.fileName)}) format('woff2');
	font-weight: ${MIN_WEIGHT} ${MAX_WEIGHT};
	font-display: swap;${files.length > 1 ? `\n\tunicode-range: ${unicodeRange(file.codePoints)};` : ''}
}`,
	);
	const monospace = spacing === 'monospace';
	return `${faces.join('\n\n')}

${monospace ? 'code, pre' : 'body'} {
	font-family: ${cssString(familyName)}, ${monospace ? 'monospace' : 'sans-serif'};
	font-weight: ${weight};
}`;
}
