import opentype from 'opentype.js';
import type { Glyph } from '../state/types';
import { type ParsedPathNode, parsedPathToStrokes, parsePath } from './parser';
import { characterCodePoint } from './characters';
import { drawStroke, type PenPoint } from './penGeometry';
import { weightName, weightToThickness } from './weight';

/** Hershey occidental fonts are drawn on a grid of roughly -16..16, with y pointing down. */
const HERSHEY_EM = 32;
/** The y coordinate of the baseline in the Hershey roman/italic/script fonts. */
const HERSHEY_BASELINE = 9;
const UNITS_PER_EM = 1000;
const SCALE = UNITS_PER_EM / HERSHEY_EM;

export interface FontOptions {
	familyName: string;
	/** The weight class, 100 (Thin) to 900 (Black); it sets the pen thickness and the style name. */
	weight: number;
}

/**
 * Converts one Hershey glyph to an OpenType glyph, or returns null if it has no character mapped.
 * Throws if the Hershey data cannot be parsed.
 */
export function hersheyToFontGlyph(glyph: Glyph, thickness: number): opentype.Glyph | null {
	const codePoint = characterCodePoint(glyph.character);
	if (codePoint === undefined) return null;

	const parsed = parsePath(glyph.value);
	if (parsed.error && parsed.nodes.length === 0) throw parsed.error;
	// parsePath calls the left and right hand side bearings x and y.
	const left = parsed.x;
	const right = parsed.y;
	const radius = thickness / 2;

	// Shift by the pen radius so thicker pens keep the original spacing between strokes.
	const toFont = (node: ParsedPathNode): PenPoint => ({
		x: Math.round((node.x - left + radius) * SCALE),
		y: Math.round((HERSHEY_BASELINE - node.y) * SCALE),
	});

	const path = new opentype.Path();
	for (const stroke of parsedPathToStrokes(parsed.nodes)) {
		drawStroke(path, stroke.map(toFont), radius * SCALE);
	}

	return new opentype.Glyph({
		name: glyphName(codePoint),
		unicode: codePoint,
		advanceWidth: Math.max(0, Math.round((right - left + thickness) * SCALE)),
		path,
	});
}

function glyphName(codePoint: number): string {
	if (codePoint === 0x20) return 'space';
	return `uni${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function outlinesToFont(glyphs: Glyph[], options: FontOptions): opentype.Font {
	// The .notdef glyph is required and must be the first glyph.
	const notdefGlyph = new opentype.Glyph({
		name: '.notdef',
		advanceWidth: Math.round(UNITS_PER_EM / 2),
		path: new opentype.Path(),
	});
	const fontGlyphs = [notdefGlyph];
	const seen = new Set<number>();
	for (const glyph of glyphs) {
		const fontGlyph = hersheyToFontGlyph(glyph, weightToThickness(options.weight));
		if (!fontGlyph || fontGlyph.unicode === undefined || seen.has(fontGlyph.unicode)) continue;
		seen.add(fontGlyph.unicode);
		fontGlyphs.push(fontGlyph);
	}

	return new opentype.Font({
		familyName: options.familyName,
		styleName: weightName(options.weight),
		// The typings say string, but opentype.js writes this number into OS/2 usWeightClass.
		weightClass: Math.round(options.weight) as unknown as string,
		unitsPerEm: UNITS_PER_EM,
		ascender: Math.round((HERSHEY_BASELINE + HERSHEY_EM / 2) * SCALE),
		descender: -Math.round((HERSHEY_EM / 2 - HERSHEY_BASELINE) * SCALE),
		glyphs: fontGlyphs,
	});
}
