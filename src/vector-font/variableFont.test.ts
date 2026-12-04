import fs from 'node:fs';
import opentype from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { decompress } from 'woff2-encoder';
import type { Glyph } from '../state/types';
import { characterCodePoint, displayCharacter } from './characters';
import { exportFont, fontFileName } from './exportFont';
import { familyNameFromFile, jhfToGlyphs, splitJhf } from './jhf';
import { buildVariableFont, hersheyGlyphOutline } from './variableFont';
import { standardWeightThickness, weightName, weightToThickness } from './weight';

function loadFutural() {
	const lines = fs.readFileSync('hershey/futural.jhf', 'utf-8').split('\n').filter(Boolean);
	const characters: string[] = JSON.parse(fs.readFileSync('hershey/futural.json', 'utf-8'));
	return lines.map((value, i) => ({ value, character: characters[i] ?? '' }));
}

/** Parses the default (Regular) instance; opentype.js does not apply variations. */
function parse(glyphs: Glyph[]) {
	return opentype.parse(buildVariableFont(glyphs, { familyName: 'Test' }).buffer);
}

describe('buildVariableFont', () => {
	it('builds a font that opentype.js can read', () => {
		const glyphs = loadFutural();
		const parsed = parse(glyphs);

		expect(parsed.outlinesFormat).toBe('truetype');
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

	it('has a weight axis from Thin to Black with named instances', () => {
		const font = parse(loadFutural());
		const [axis] = font.tables.fvar.axes;
		expect(axis).toMatchObject({
			tag: 'wght',
			minValue: 100,
			defaultValue: 400,
			maxValue: 900,
		});
		expect(font.tables.fvar.instances.map((i: { name: { en: string } }) => i.name.en)).toEqual([
			'Thin',
			'ExtraLight',
			'Light',
			'Regular',
			'Medium',
			'SemiBold',
			'Bold',
			'ExtraBold',
			'Black',
		]);
		expect(font.tables.os2.usWeightClass).toBe(400);
		expect(font.names.fontFamily.en).toBe('Test');
		// The Hershey distribution asks for this acknowledgement to travel with the font data.
		expect(font.names.copyright.en).toContain('Dr. A. V. Hershey');
		expect(font.names.license.en).toContain('James Hurt');
	});

	it('draws every weight by blending the Regular outline with the Thin or Black one', () => {
		// What a font renderer does with the gvar and avar tables: move each point along a straight
		// line, by how far the weight's pen size is from Regular towards the end of the axis.
		const regular = standardWeightThickness(400);
		for (const glyph of loadFutural().filter((g) => g.character)) {
			const base = hersheyGlyphOutline(glyph.value, regular);
			for (const weight of [150, 333, 700, 850]) {
				const end = weight < 400 ? 100 : 900;
				const master = hersheyGlyphOutline(glyph.value, standardWeightThickness(end));
				const t =
					(weightToThickness(weight) - regular) /
					(standardWeightThickness(end) - regular);
				const expected = hersheyGlyphOutline(glyph.value, weightToThickness(weight));
				const blended = base.contours.flat().map((p, i) => {
					const q = master.contours.flat()[i];
					return { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
				});
				expect(blended).toHaveLength(expected.contours.flat().length);
				expected.contours.flat().forEach((p, i) => {
					expect(Math.abs(blended[i].x - p.x)).toBeLessThanOrEqual(1);
					expect(Math.abs(blended[i].y - p.y)).toBeLessThanOrEqual(1);
				});
			}
		}
	});

	it('exports a valid WOFF2 file', async () => {
		const glyphs = loadFutural();
		const woff2 = await exportFont(glyphs, { familyName: 'Test' });
		expect(new TextDecoder().decode(woff2.slice(0, 4))).toBe('wOF2');
		expect(woff2.length).toBeLessThan(buildVariableFont(glyphs, { familyName: 'Test' }).length);
		const roundTrip = opentype.parse((await decompress(woff2)).buffer);
		expect(roundTrip.charToGlyph('g').path.commands.length).toBeGreaterThan(0);
		expect(roundTrip.tables.fvar.axes[0].tag).toBe('wght');
	});

	it('maps characters outside the Basic Multilingual Plane', () => {
		const [, exclamation] = loadFutural();
		const font = parse([{ ...exclamation, character: '🌲' }]);
		expect(font.charToGlyph('🌲').index).toBe(1);
	});

	it('names the family after the file or example page', () => {
		expect(familyNameFromFile('/font-futural.html')).toBe('Hershey Futural');
		expect(familyNameFromFile('cyrilc_1.jhf')).toBe('Hershey Cyrilc 1');
		expect(familyNameFromFile('/')).toBe('Hershey');
		expect(fontFileName('Hershey Futural')).toBe('HersheyFutural[wght].woff2');
	});
});

describe('jhf files', () => {
	it('joins glyphs that are hard-wrapped at 72 characters', () => {
		const long = `12345 40G]${'RF'.repeat(39)}`;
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
		expect(parse(glyphs).glyphs.length).toBe(1 + used.length);
	});
});

describe('font weight', () => {
	it('maps Regular to a pen of 1 and doubles it every 200', () => {
		expect(weightToThickness(400)).toBe(1);
		expect(weightToThickness(600)).toBe(2);
		expect(weightName(400)).toBe('Regular');
		expect(weightName(690)).toBe('Bold');
	});

	it('draws weights between the standard ones with a pen in between', () => {
		expect(weightToThickness(650)).toBeCloseTo((2 + 2 ** 1.5) / 2);
		expect(weightToThickness(100)).toBeCloseTo(2 ** -1.5);
		expect(weightToThickness(950)).toBe(weightToThickness(900));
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
		const font = parse([{ ...space, character: 'U+E000' }]);
		expect(font.glyphs.get(1).unicode).toBe(0xe000);
	});
});
