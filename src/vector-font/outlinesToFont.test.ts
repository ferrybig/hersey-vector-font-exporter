import fs from 'node:fs';
import opentype from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { decompress } from 'woff2-encoder';
import { characterCodePoint, displayCharacter } from './characters';
import { exportFont } from './exportFont';
import { familyNameFromFile, jhfToGlyphs, splitJhf } from './jhf';
import { outlinesToFont } from './outlinesToFont';
import { weightName, weightToThickness } from './weight';

function loadFutural() {
	const lines = fs.readFileSync('hershey/futural.jhf', 'utf-8').split('\n').filter(Boolean);
	const characters: string[] = JSON.parse(fs.readFileSync('hershey/futural.json', 'utf-8'));
	return lines.map((value, i) => ({ value, character: characters[i] ?? '' }));
}

describe('outlinesToFont', () => {
	it('builds a font that survives a write and parse', () => {
		const glyphs = loadFutural();
		const font = outlinesToFont(glyphs, { familyName: 'Test', weight: 400 });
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
		const woff2 = await exportFont(glyphs, { familyName: 'Test', weight: 600 }, 'woff2');
		expect(new TextDecoder().decode(woff2.slice(0, 4))).toBe('wOF2');
		const otf = await exportFont(glyphs, { familyName: 'Test', weight: 600 }, 'otf');
		expect(woff2.length).toBeLessThan(otf.length);
		const roundTrip = opentype.parse((await decompress(woff2)).buffer);
		expect(roundTrip.charToGlyph('g').path.commands.length).toBeGreaterThan(0);
	});

	it('names the family after the file or example page', () => {
		expect(familyNameFromFile('/font-futural.html')).toBe('Hershey Futural');
		expect(familyNameFromFile('cyrilc_1.jhf')).toBe('Hershey Cyrilc 1');
		expect(familyNameFromFile('/')).toBe('Hershey');
	});
});

describe('jhf files', () => {
	it('joins glyphs that are hard-wrapped at 72 characters', () => {
		const long = '12345 40G]' + 'RF'.repeat(39);
		const wrapped = `12345  1JZ\n${long.slice(0, 72)}\n${long.slice(72)}\n`;
		expect(splitJhf(wrapped)).toEqual(['12345  1JZ', long]);
	});

	it('assumes ASCII order when the font starts with an empty glyph', () => {
		const glyphs = jhfToGlyphs('12345  1JZ\n12345  9MWRFRT RRYQZR[SZRY\n');
		expect(glyphs.map((g) => g.character)).toEqual([' ', '!']);
		expect(jhfToGlyphs('12345  9MWRFRT RRYQZR[SZRY\n')[0].character).toBe('');
		expect(jhfToGlyphs('12345  1JZ\n', ['x'])[0].character).toBe('x');
	});
});

describe('bundled Hershey fonts', () => {
	const fonts = fs.readdirSync('hershey').filter((f) => f.endsWith('.jhf'));
	it.each(fonts)('%s has a matching character map and exports', (file) => {
		const text = fs.readFileSync(`hershey/${file}`, 'utf-8');
		const mapFile = `hershey/${file.replace(/\.jhf$/, '.json')}`;
		const characters: string[] = JSON.parse(fs.readFileSync(mapFile, 'utf-8'));
		const glyphs = jhfToGlyphs(text, characters);
		expect(characters).toHaveLength(glyphs.length);
		const used = characters.filter(Boolean);
		expect(new Set(used).size).toBe(used.length);
		const font = opentype.parse(outlinesToFont(glyphs, { familyName: 'Test', weight: 400 }).toArrayBuffer());
		expect(font.glyphs.length).toBe(1 + used.length);
	});
});

describe('font weight', () => {
	it('maps Regular to a pen of 1 and doubles it every 200', () => {
		expect(weightToThickness(400)).toBe(1);
		expect(weightToThickness(600)).toBe(2);
		expect(weightName(400)).toBe('Regular');
		expect(weightName(690)).toBe('Bold');
	});

	it('writes the weight class and style name into the font', () => {
		const glyphs = loadFutural();
		const font = opentype.parse(
			outlinesToFont(glyphs, { familyName: 'Test', weight: 700 }).toArrayBuffer(),
		);
		expect(font.tables.os2.usWeightClass).toBe(700);
		expect(font.names.fontSubfamily.en).toBe('Bold');
	});
});

describe('characters', () => {
	it('reads code point notation and shows Private Use characters that way', () => {
		expect(characterCodePoint('U+E001')).toBe(0xe001);
		expect(characterCodePoint('u+1f332')).toBe(0x1f332);
		expect(characterCodePoint('A')).toBe(65);
		expect(characterCodePoint('')).toBeUndefined();
		expect(displayCharacter('\ue001')).toBe('U+E001');
		expect(displayCharacter('A')).toBe('A');
	});

	it('exports a glyph mapped with code point notation', () => {
		const [space] = loadFutural();
		const font = opentype.parse(
			outlinesToFont([{ ...space, character: 'U+E000' }], { familyName: 'Test', weight: 400 }).toArrayBuffer(),
		);
		expect(font.glyphs.get(1).unicode).toBe(0xe000);
	});
});
