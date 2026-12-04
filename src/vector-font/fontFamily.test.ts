import fs from 'node:fs';
import opentype from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { decompress } from 'woff2-encoder';
import { assignCharacters, exportFamily, familyCss, unicodeRange } from './fontFamily';
import { jhfToGlyphs } from './jhf';
import { crc32, zip } from './zip';

function load(font: string) {
	return jhfToGlyphs(
		fs.readFileSync(`hershey/${font}.jhf`, 'utf-8'),
		JSON.parse(fs.readFileSync(`hershey/${font}.json`, 'utf-8')),
	);
}

describe('font families', () => {
	it('gives each font only the characters the fonts before it lack', () => {
		const [roman, greek] = assignCharacters([
			{ familyName: 'Roman', glyphs: load('futural') },
			{ familyName: 'Greek', glyphs: load('greek') },
		]);
		const chars = (glyphs: { character: string }[]) => new Set(glyphs.map((g) => g.character));
		expect(chars(roman).has('A')).toBe(true);
		expect(chars(greek).has('A')).toBe(false); // Roman has it already
		expect(chars(greek).has('Ω')).toBe(true);
	});

	it('writes runs of code points as ranges', () => {
		expect(unicodeRange([0x41, 0x42, 0x43, 0x20, 0x3a9, 0x1f332])).toBe(
			'U+20, U+41-43, U+3A9, U+1F332',
		);
	});

	it('exports a file per font, each holding only its own characters', async () => {
		const files = await exportFamily(
			[
				{ familyName: 'Hershey Futural', glyphs: load('futural') },
				{ familyName: 'Hershey Greek', glyphs: load('greek') },
				{ familyName: 'Hershey Futuram', glyphs: load('futuram') }, // adds nothing new
			],
			'proportional',
		);
		expect(files.map((f) => f.fileName)).toEqual([
			'HersheyFutural[wght].woff2',
			'HersheyGreek[wght].woff2',
		]);
		const greek = opentype.parse((await decompress(files[1].data)).buffer);
		expect(greek.charToGlyph('Ω').index).toBeGreaterThan(0);
		expect(greek.charToGlyph('A').index).toBe(0); // .notdef: Futural has A

		const css = familyCss('Hershey Futural', files, 'proportional', 400);
		expect(css.match(/@font-face/g)).toHaveLength(2);
		expect(css).toContain(
			"font-family: 'Hershey Futural';\n\tsrc: url('HersheyGreek[wght].woff2')",
		);
		expect(css).toContain(`unicode-range: ${unicodeRange(files[1].codePoints)};`);
	});

	it('leaves out unicode-range for a single file', () => {
		const css = familyCss(
			'X',
			[{ fileName: 'X[wght].woff2', codePoints: [65] }],
			'monospace',
			700,
		);
		expect(css).not.toContain('unicode-range');
		expect(css).toContain("code, pre {\n\tfont-family: 'X', monospace;\n\tfont-weight: 700;");
	});
});

describe('zip', () => {
	it('computes the standard CRC-32', () => {
		expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
	});

	it('writes local headers, a central directory and its end record', () => {
		const archive = zip([
			{ name: 'a.txt', data: new TextEncoder().encode('hello') },
			{ name: 'fonts.css', data: new TextEncoder().encode('body {}') },
		]);
		const view = new DataView(archive.buffer);
		expect(view.getUint32(0, true)).toBe(0x04034b50);
		const end = archive.length - 22;
		expect(view.getUint32(end, true)).toBe(0x06054b50);
		expect(view.getUint16(end + 10, true)).toBe(2); // entries
		const centralOffset = view.getUint32(end + 16, true);
		expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);
	});
});
