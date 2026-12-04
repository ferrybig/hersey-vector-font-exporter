import fs from 'node:fs';
import opentype from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { characterCodePoint } from './characters';
import { jhfToGlyphs } from './jhf';
import { computeKerning } from './kerning';
import { buildVariableFont } from './variableFont';

function load(font: string) {
	return jhfToGlyphs(
		fs.readFileSync(`hershey/${font}.jhf`, 'utf-8'),
		JSON.parse(fs.readFileSync(`hershey/${font}.json`, 'utf-8')),
	);
}

function kerningOf(font: string) {
	const pairs = computeKerning(
		load(font).flatMap((g) => {
			const codePoint = characterCodePoint(g.character);
			return codePoint === undefined ? [] : [{ codePoint, value: g.value }];
		}),
	);
	return (pair: string) =>
		pairs.find((p) => String.fromCodePoint(p.left, p.right) === pair)?.adjustment ?? 0;
}

describe('computeKerning', () => {
	it('closes up pairs whose shapes leave room, and leaves straight and round sides alone', () => {
		const kern = kerningOf('futural');
		for (const pair of ['AV', 'VA', 'To', 'LT', 'Yo', 'T.', 'P.']) {
			expect(kern(pair), pair).toBeLessThan(-1);
		}
		for (const pair of ['HH', 'oo', 'no', 'nn', 'll']) {
			expect(kern(pair), pair).toBe(0);
		}
	});

	it('does not kern symbols, digits or CJK', () => {
		const kern = kerningOf('futural');
		for (const pair of ['//', '<<', '+-', '17', '7/']) {
			expect(kern(pair), pair).toBe(0);
		}
		expect(
			computeKerning(
				load('japanese').flatMap((g) => {
					const codePoint = characterCodePoint(g.character);
					return codePoint === undefined ? [] : [{ codePoint, value: g.value }];
				}),
			),
		).toEqual([]);
	});
});

describe('spacing', () => {
	it('writes the kerning into the font', () => {
		const font = opentype.parse(
			buildVariableFont(load('futural'), { familyName: 'Test' }).buffer,
		);
		const kern = (pair: string) =>
			font.getKerningValue(font.charToGlyph(pair[0]), font.charToGlyph(pair[1]));
		expect(kern('AV')).toBeLessThan(-30);
		expect(kern('HH')).toBe(0);
	});

	it('puts every glyph in an equal cell in a monospace font, without kerning', () => {
		const font = opentype.parse(
			buildVariableFont(load('futural'), { familyName: 'Test', spacing: 'monospace' }).buffer,
		);
		const widths = new Set(
			Array.from({ length: font.glyphs.length }, (_, i) => font.glyphs.get(i).advanceWidth),
		);
		expect(widths.size).toBe(1);
		expect(font.tables.post.isFixedPitch).toBe(1);
		expect(font.tables.gpos).toBeUndefined();
		// The widest glyphs are squeezed into the cell rather than sticking out of it.
		const w = font.charToGlyph('W');
		expect(w.getBoundingBox().x2).toBeLessThanOrEqual(w.advanceWidth ?? 0);
	});
});
