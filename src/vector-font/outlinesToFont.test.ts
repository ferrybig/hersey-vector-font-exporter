import fs from 'node:fs';
import opentype from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { decompress } from 'woff2-encoder';
import { exportFont, familyNameFromLocation } from './exportFont';
import { outlinesToFont } from './outlinesToFont';

function loadFutural() {
	const lines = fs.readFileSync('hershey/futural.jhf', 'utf-8').split('\n').filter(Boolean);
	const characters: string[] = JSON.parse(fs.readFileSync('hershey/futural.json', 'utf-8'));
	return lines.map((value, i) => ({ value, character: characters[i] ?? '' }));
}

describe('outlinesToFont', () => {
	it('builds a font that survives a write and parse', () => {
		const glyphs = loadFutural();
		const font = outlinesToFont(glyphs, { familyName: 'Test', thickness: 1 });
		const parsed = opentype.parse(font.toArrayBuffer());

		// .notdef + every glyph with a character mapped
		expect(parsed.glyphs.length).toBe(1 + glyphs.filter((g) => g.character).length);
		const a = parsed.charToGlyph('A');
		// Futural A: left -9 (I), right 9 ([), plus one pen width; 19 units * 31.25
		expect(a.advanceWidth).toBe(594);
		const box = a.getBoundingBox();
		// Apex at y=-12 (F), plus the pen radius, above the baseline at y=9
		expect(box.y2).toBeCloseTo((21 + 0.5) * 31.25, -1);
		expect(box.y1).toBeCloseTo(-0.5 * 31.25, -1);
		const space = parsed.charToGlyph(' ');
		expect(space.path.commands).toHaveLength(0);
		expect(space.advanceWidth).toBeGreaterThan(0);
	});

	it('exports a valid WOFF2 file', async () => {
		const glyphs = loadFutural();
		const woff2 = await exportFont(glyphs, { familyName: 'Test', thickness: 2 }, 'woff2');
		expect(new TextDecoder().decode(woff2.slice(0, 4))).toBe('wOF2');
		const otf = await exportFont(glyphs, { familyName: 'Test', thickness: 2 }, 'otf');
		expect(woff2.length).toBeLessThan(otf.length);
		const roundTrip = opentype.parse((await decompress(woff2)).buffer);
		expect(roundTrip.charToGlyph('g').path.commands.length).toBeGreaterThan(0);
	});

	it('names the family after the example page', () => {
		expect(familyNameFromLocation('/font-futural.html')).toBe('Hershey Futural');
		expect(familyNameFromLocation('/')).toBe('Hershey');
	});
});
