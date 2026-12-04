import type { Glyph } from '../state/types';
import { characterCodePoint } from './characters';
import { computeKerning, type KerningGlyph, type KerningPair } from './kerning';
import { parsedPathToStrokes, parsePath } from './parser';
import { type Contour, strokeContours } from './penGeometry';
import { BinaryWriter, tableChecksum } from './sfnt/BinaryWriter';
import {
	DEFAULT_WEIGHT,
	MAX_WEIGHT,
	MIN_WEIGHT,
	standardWeightThickness,
	WEIGHT_NAMES,
} from './weight';

/**
 * Builds a variable TrueType font with a weight axis from Hershey glyphs.
 *
 * The font stores each glyph drawn with the Regular pen, plus how every point moves at the
 * Thin and Black ends of the axis (the gvar table). Every outline point is a centre-line point
 * plus the pen radius times a fixed vector, so it moves in a straight line as the pen grows:
 * blending the ends gives exactly the outline of any pen size in between. The avar table bends
 * the weight axis so that each weight gets the pen size the preview uses.
 *
 * No library writes variable fonts yet (opentype.js reads gvar but cannot write it), so this
 * writes the tables itself. https://learn.microsoft.com/en-us/typography/opentype/spec/otff
 */

/** Hershey occidental fonts are drawn on a grid of roughly -16..16, with y pointing down. */
const HERSHEY_EM = 32;
/** The y coordinate of the baseline in the Hershey roman/italic/script fonts. */
const HERSHEY_BASELINE = 9;
const UNITS_PER_EM = 1000;
const SCALE = UNITS_PER_EM / HERSHEY_EM;
const ASCENDER = Math.round((HERSHEY_BASELINE + HERSHEY_EM / 2) * SCALE);
const DESCENDER = -Math.round((HERSHEY_EM / 2 - HERSHEY_BASELINE) * SCALE);

/** The weights whose outlines the font stores; the default must be first. */
const DEFAULT_MASTER = 0;
const MASTERS = [DEFAULT_WEIGHT, MIN_WEIGHT, MAX_WEIGHT] as const;

/** Name table ids for the axis and its named instances. */
const WEIGHT_AXIS_NAME_ID = 256;
const FIRST_INSTANCE_NAME_ID = 257;

/** The flag on a glyph's first point that tells rasterizers its contours overlap. */
const OVERLAP_SIMPLE = 0x40;

/**
 * Proportional fonts keep each glyph's own width and kern pairs like AV, for body text.
 * Monospace fonts put every glyph in a cell as wide as the widest, for code and tables.
 */
export type Spacing = 'proportional' | 'monospace';

export interface VariableFontOptions {
	familyName: string;
	/** Proportional by default. */
	spacing?: Spacing;
}

/** The most kerning pairs stored: enough for any Hershey font, and well within GPOS limits. */
const MAX_KERNING_PAIRS = 12000;

/** A glyph outline in font units, with TrueType's clockwise outer contours. */
export interface GlyphOutline {
	contours: Contour[];
	advanceWidth: number;
}

/** The distance between a Hershey glyph's side bearings, in Hershey units. */
function hersheyWidth(value: string): number {
	const parsed = parsePath(value);
	// parsePath calls the left and right hand side bearings x and y.
	return parsed.y - parsed.x;
}

/**
 * Draws a Hershey glyph with a pen of the given thickness, in font units. With a cell width (in
 * Hershey units) the glyph is centred in a cell that wide, for monospace fonts; a wider glyph is
 * squeezed to fit. Only the centre line is squeezed, so the pen stays round.
 */
export function hersheyGlyphOutline(
	value: string,
	thickness: number,
	cellWidth?: number,
): GlyphOutline {
	const parsed = parsePath(value);
	if (parsed.error && parsed.nodes.length === 0) throw parsed.error;
	const width = hersheyWidth(value);
	const cell = cellWidth ?? width;
	const squeeze = cellWidth !== undefined && width > cellWidth ? cellWidth / width : 1;
	const centre = (parsed.x + parsed.y) / 2;
	const radius = thickness / 2;
	const contours = parsedPathToStrokes(parsed.nodes).flatMap((stroke) =>
		strokeContours(
			// Shift by the pen radius so thicker pens keep the original spacing between strokes.
			stroke.map((node) => ({
				x: ((node.x - centre) * squeeze + cell / 2 + radius) * SCALE,
				y: (HERSHEY_BASELINE - node.y) * SCALE,
			})),
			radius * SCALE,
		).map((contour) =>
			contour
				.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), onCurve: p.onCurve }))
				// strokeContours winds counter-clockwise; TrueType wants clockwise.
				.reverse(),
		),
	);
	return {
		contours,
		advanceWidth: Math.max(0, Math.round((cell + thickness) * SCALE)),
	};
}

interface FontGlyph {
	codePoint?: number;
	/** The outline at each of MASTERS, with the same points in the same order. */
	masters: GlyphOutline[];
}

interface Bounds {
	xMin: number;
	yMin: number;
	xMax: number;
	yMax: number;
}

function bounds(contours: Contour[]): Bounds | null {
	const points = contours.flat();
	if (points.length === 0) return null;
	return {
		xMin: Math.min(...points.map((p) => p.x)),
		yMin: Math.min(...points.map((p) => p.y)),
		xMax: Math.max(...points.map((p) => p.x)),
		yMax: Math.max(...points.map((p) => p.y)),
	};
}

/** The axis position from -1 (Thin) through 0 (Regular) to 1 (Black), before avar. */
function defaultNormalize(weight: number): number {
	return weight < DEFAULT_WEIGHT
		? (weight - DEFAULT_WEIGHT) / (DEFAULT_WEIGHT - MIN_WEIGHT)
		: (weight - DEFAULT_WEIGHT) / (MAX_WEIGHT - DEFAULT_WEIGHT);
}

/** The axis position at which blending the masters gives this weight's pen size. */
function penNormalize(weight: number): number {
	const regular = standardWeightThickness(DEFAULT_WEIGHT);
	const thickness = standardWeightThickness(weight);
	return weight < DEFAULT_WEIGHT
		? (thickness - regular) / (regular - standardWeightThickness(MIN_WEIGHT))
		: (thickness - regular) / (standardWeightThickness(MAX_WEIGHT) - regular);
}

export function buildVariableFont(
	glyphs: Glyph[],
	options: VariableFontOptions,
): Uint8Array<ArrayBuffer> {
	const monospace = options.spacing === 'monospace';
	const unique = uniqueGlyphs(glyphs);
	const fontGlyphs = collectGlyphs(unique, monospace);
	const names = makeNames(options.familyName);
	// A monospace font keeps every glyph in its cell: no kerning.
	const kerning = monospace ? [] : computeKerning(unique);
	const glyf = makeGlyfAndLoca(fontGlyphs);
	const tables: Record<string, Uint8Array> = {
		head: makeHead(fontGlyphs),
		hhea: makeHhea(fontGlyphs),
		maxp: makeMaxp(fontGlyphs),
		'OS/2': makeOs2(fontGlyphs, monospace, kerning.length > 0),
		hmtx: makeHmtx(fontGlyphs),
		cmap: makeCmap(fontGlyphs),
		loca: glyf.loca,
		glyf: glyf.glyf,
		name: makeName(names),
		post: makePost(monospace),
		fvar: makeFvar(),
		avar: makeAvar(),
		gvar: makeGvar(fontGlyphs),
		HVAR: makeHvar(fontGlyphs),
		STAT: makeStat(),
	};
	if (kerning.length > 0) tables.GPOS = makeGpos(fontGlyphs, kerning);
	return writeSfnt(tables);
}

/** The glyphs that have a character, the first one for each character. */
function uniqueGlyphs(glyphs: Glyph[]): KerningGlyph[] {
	const byCodePoint = new Map<number, KerningGlyph>();
	for (const glyph of glyphs) {
		const codePoint = characterCodePoint(glyph.character);
		if (codePoint === undefined || byCodePoint.has(codePoint)) continue;
		byCodePoint.set(codePoint, { codePoint, value: glyph.value });
	}
	// In code point order, so runs of characters get runs of glyph ids in the cmap.
	return [...byCodePoint.values()].sort((a, b) => a.codePoint - b.codePoint);
}

/**
 * The cell of a monospace font: wide enough for most glyphs (85% of them), so the few very wide
 * ones, like W, M and @, are squeezed a little rather than spreading out every other glyph.
 */
function monospaceCellWidth(glyphs: KerningGlyph[]): number {
	const widths = glyphs.map((g) => hersheyWidth(g.value)).sort((a, b) => a - b);
	if (widths.length === 0) return 0;
	return widths[Math.min(widths.length - 1, Math.floor(widths.length * 0.85))];
}

function collectGlyphs(glyphs: KerningGlyph[], monospace: boolean): FontGlyph[] {
	const thicknesses = MASTERS.map(standardWeightThickness);
	const cellWidth = monospace ? monospaceCellWidth(glyphs) : undefined;
	// The .notdef glyph is required and must be the first glyph.
	const notdef: FontGlyph = {
		masters: thicknesses.map((t) => ({
			contours: [],
			advanceWidth:
				cellWidth === undefined ? UNITS_PER_EM / 2 : Math.round((cellWidth + t) * SCALE),
		})),
	};
	return [
		notdef,
		...glyphs.map(({ codePoint, value }) => ({
			codePoint,
			masters: thicknesses.map((t) => hersheyGlyphOutline(value, t, cellWidth)),
		})),
	];
}

function defaultOutline(glyph: FontGlyph): GlyphOutline {
	return glyph.masters[DEFAULT_MASTER];
}

/** The extremes over every master, for the metrics that must fit the boldest outlines. */
function allMastersBounds(glyphs: FontGlyph[]): Bounds {
	const boxes = glyphs
		.flatMap((g) => g.masters.map((m) => bounds(m.contours)))
		.filter((b) => b !== null);
	return {
		xMin: Math.min(0, ...boxes.map((b) => b.xMin)),
		yMin: Math.min(DESCENDER, ...boxes.map((b) => b.yMin)),
		xMax: Math.max(0, ...boxes.map((b) => b.xMax)),
		yMax: Math.max(ASCENDER, ...boxes.map((b) => b.yMax)),
	};
}

function makeHead(glyphs: FontGlyph[]): Uint8Array {
	const boxes = glyphs.map((g) => bounds(defaultOutline(g).contours)).filter((b) => b !== null);
	if (boxes.length === 0) boxes.push({ xMin: 0, yMin: 0, xMax: 0, yMax: 0 });
	const now = new Date();
	return new BinaryWriter()
		.u16(1)
		.u16(0)
		.fixed(1) // fontRevision
		.u32(0) // checksumAdjustment, set by writeSfnt
		.u32(0x5f0f3cf5)
		.u16(0b11) // baseline at y=0, left sidebearing point at x=0
		.u16(UNITS_PER_EM)
		.dateTime(now)
		.dateTime(now)
		.i16(Math.min(...boxes.map((b) => b.xMin)))
		.i16(Math.min(...boxes.map((b) => b.yMin)))
		.i16(Math.max(...boxes.map((b) => b.xMax)))
		.i16(Math.max(...boxes.map((b) => b.yMax)))
		.u16(0) // macStyle
		.u16(8) // lowestRecPPEM
		.i16(2) // fontDirectionHint
		.i16(1) // indexToLocFormat: 32-bit offsets
		.i16(0)
		.toUint8Array();
}

function makeHhea(glyphs: FontGlyph[]): Uint8Array {
	const outlines = glyphs.map(defaultOutline);
	const drawn = outlines.map((o) => ({ o, b: bounds(o.contours) })).filter((x) => x.b !== null);
	if (drawn.length === 0)
		drawn.push({ o: outlines[0], b: { xMin: 0, yMin: 0, xMax: 0, yMax: 0 } });
	return new BinaryWriter()
		.u16(1)
		.u16(0)
		.i16(ASCENDER)
		.i16(DESCENDER)
		.i16(0) // lineGap
		.u16(Math.max(...glyphs.flatMap((g) => g.masters.map((m) => m.advanceWidth))))
		.i16(Math.min(...drawn.map((x) => x.b?.xMin ?? 0)))
		.i16(Math.min(...drawn.map((x) => x.o.advanceWidth - (x.b?.xMax ?? 0))))
		.i16(Math.max(...drawn.map((x) => x.b?.xMax ?? 0)))
		.i16(1) // caretSlopeRise
		.i16(0) // caretSlopeRun
		.i16(0) // caretOffset
		.i16(0)
		.i16(0)
		.i16(0)
		.i16(0)
		.i16(0) // metricDataFormat
		.u16(glyphs.length) // numberOfHMetrics
		.toUint8Array();
}

function makeMaxp(glyphs: FontGlyph[]): Uint8Array {
	const outlines = glyphs.map(defaultOutline);
	return new BinaryWriter()
		.u32(0x00010000)
		.u16(glyphs.length)
		.u16(Math.max(...outlines.map((o) => o.contours.flat().length)))
		.u16(Math.max(...outlines.map((o) => o.contours.length)))
		.u16(0) // maxCompositePoints
		.u16(0) // maxCompositeContours
		.u16(2) // maxZones
		.u16(0) // maxTwilightPoints
		.u16(0) // maxStorage
		.u16(0) // maxFunctionDefs
		.u16(0) // maxInstructionDefs
		.u16(0) // maxStackElements
		.u16(0) // maxSizeOfInstructions
		.u16(0) // maxComponentElements
		.u16(0) // maxComponentDepth
		.toUint8Array();
}

/** A metric from the default outline of a character, such as the height of x for the x-height. */
function characterTop(glyphs: FontGlyph[], character: string, fallback: number): number {
	const glyph = glyphs.find((g) => g.codePoint === character.codePointAt(0));
	const box = glyph && bounds(defaultOutline(glyph).contours);
	return box ? box.yMax : fallback;
}

function makeOs2(glyphs: FontGlyph[], monospace: boolean, kerned: boolean): Uint8Array {
	const widths = glyphs.map((g) => defaultOutline(g).advanceWidth).filter((w) => w > 0);
	const codePoints = glyphs.flatMap((g) => (g.codePoint === undefined ? [] : [g.codePoint]));
	const extremes = allMastersBounds(glyphs);
	const hasLatin = codePoints.some((cp) => cp >= 0x41 && cp <= 0x7a);
	return (
		new BinaryWriter()
			.u16(4) // version
			.i16(Math.round(widths.reduce((a, b) => a + b, 0) / Math.max(1, widths.length)))
			.u16(DEFAULT_WEIGHT) // usWeightClass of the default instance
			.u16(5) // usWidthClass: normal
			.u16(0) // fsType: installable
			.i16(650) // ySubscriptXSize
			.i16(600)
			.i16(0)
			.i16(75)
			.i16(650) // ySuperscriptXSize
			.i16(600)
			.i16(0)
			.i16(350)
			.i16(50) // yStrikeoutSize
			.i16(Math.round(characterTop(glyphs, 'x', 438) / 2))
			.i16(0) // sFamilyClass
			// PANOSE: any, except a Latin text font that is monospaced, which some apps look for.
			.write(monospace ? new Uint8Array([2, 0, 0, 9, 0, 0, 0, 0, 0, 0]) : new Uint8Array(10))
			.u32(0) // ulUnicodeRange1-4
			.u32(0)
			.u32(0)
			.u32(0)
			.tag('NONE') // achVendID
			.u16(0x40 | 0x80) // fsSelection: REGULAR, USE_TYPO_METRICS
			.u16(Math.min(0xffff, Math.min(...codePoints, 0xffff)))
			.u16(Math.min(0xffff, Math.max(...codePoints, 0)))
			.i16(ASCENDER) // sTypoAscender
			.i16(DESCENDER)
			.i16(0) // sTypoLineGap
			// Windows clips glyphs outside the win metrics, so these cover the boldest outlines.
			.u16(extremes.yMax)
			.u16(-extremes.yMin)
			.u32(hasLatin ? 1 : 0) // ulCodePageRange1: Latin 1
			.u32(0)
			.i16(characterTop(glyphs, 'x', 438)) // sxHeight
			.i16(characterTop(glyphs, 'H', 656)) // sCapHeight
			.u16(0) // usDefaultChar
			.u16(0x20) // usBreakChar
			.u16(kerned ? 2 : 0) // usMaxContext: kerning looks at pairs
			.toUint8Array()
	);
}

function makeHmtx(glyphs: FontGlyph[]): Uint8Array {
	const w = new BinaryWriter();
	for (const glyph of glyphs) {
		const outline = defaultOutline(glyph);
		w.u16(outline.advanceWidth).i16(bounds(outline.contours)?.xMin ?? 0);
	}
	return w.toUint8Array();
}

/** Runs of consecutive code points that map to consecutive glyph ids. */
function codePointRanges(glyphs: FontGlyph[], maxCodePoint: number) {
	const ranges: { start: number; end: number; glyphId: number }[] = [];
	glyphs.forEach((glyph, glyphId) => {
		const cp = glyph.codePoint;
		if (cp === undefined || cp > maxCodePoint) return;
		const last = ranges.at(-1);
		if (last && last.end + 1 === cp && last.glyphId + (cp - last.start) === glyphId) {
			last.end = cp;
		} else {
			ranges.push({ start: cp, end: cp, glyphId });
		}
	});
	return ranges;
}

function makeCmap(glyphs: FontGlyph[]): Uint8Array {
	// Format 4 for the Basic Multilingual Plane, which every platform reads.
	const segments = [
		...codePointRanges(glyphs, 0xfffe),
		{ start: 0xffff, end: 0xffff, glyphId: 0 },
	];
	const segCount = segments.length;
	const searchPower = 2 ** Math.floor(Math.log2(segCount));
	const format4 = new BinaryWriter()
		.u16(4)
		.u16(16 + 8 * segCount)
		.u16(0) // language
		.u16(segCount * 2)
		.u16(searchPower * 2)
		.u16(Math.log2(searchPower))
		.u16(segCount * 2 - searchPower * 2);
	for (const s of segments) format4.u16(s.end);
	format4.u16(0); // reservedPad
	for (const s of segments) format4.u16(s.start);
	// The last segment maps 0xFFFF to glyph 0: a delta of 1 wraps it around.
	for (const s of segments) format4.u16(s.start === 0xffff ? 1 : (s.glyphId - s.start) & 0xffff);
	for (const _ of segments) format4.u16(0); // idRangeOffset

	// Format 12 for every plane, such as the 🌲 in the symbol font.
	const groups = codePointRanges(glyphs, 0x10ffff);
	const format12 = new BinaryWriter()
		.u16(12)
		.u16(0)
		.u32(16 + 12 * groups.length)
		.u32(0) // language
		.u32(groups.length);
	for (const g of groups) format12.u32(g.start).u32(g.end).u32(g.glyphId);

	const headerSize = 4 + 4 * 8;
	const offset4 = headerSize;
	const offset12 = offset4 + format4.length;
	return new BinaryWriter()
		.u16(0)
		.u16(4)
		.u16(0) // Unicode BMP
		.u16(3)
		.u32(offset4)
		.u16(0) // Unicode full
		.u16(4)
		.u32(offset12)
		.u16(3) // Windows BMP
		.u16(1)
		.u32(offset4)
		.u16(3) // Windows full
		.u16(10)
		.u32(offset12)
		.write(format4.toUint8Array())
		.write(format12.toUint8Array())
		.toUint8Array();
}

function writeGlyph(w: BinaryWriter, contours: Contour[]) {
	const box = bounds(contours);
	if (!box) return;
	w.i16(contours.length).i16(box.xMin).i16(box.yMin).i16(box.xMax).i16(box.yMax);
	let end = -1;
	for (const contour of contours) {
		end += contour.length;
		w.u16(end);
	}
	w.u16(0); // no instructions

	const flags: number[] = [];
	const xs = new BinaryWriter();
	const ys = new BinaryWriter();
	let x = 0;
	let y = 0;
	for (const point of contours.flat()) {
		let flag = point.onCurve ? 0x01 : 0;
		if (flags.length === 0) flag |= OVERLAP_SIMPLE;
		const dx = point.x - x;
		const dy = point.y - y;
		if (dx === 0) flag |= 0x10;
		else if (Math.abs(dx) < 256) {
			flag |= 0x02 | (dx > 0 ? 0x10 : 0);
			xs.u8(Math.abs(dx));
		} else xs.i16(dx);
		if (dy === 0) flag |= 0x20;
		else if (Math.abs(dy) < 256) {
			flag |= 0x04 | (dy > 0 ? 0x20 : 0);
			ys.u8(Math.abs(dy));
		} else ys.i16(dy);
		flags.push(flag);
		x = point.x;
		y = point.y;
	}
	for (const flag of flags) w.u8(flag);
	w.write(xs.toUint8Array()).write(ys.toUint8Array());
}

function makeGlyfAndLoca(glyphs: FontGlyph[]) {
	const glyf = new BinaryWriter();
	const loca = new BinaryWriter();
	for (const glyph of glyphs) {
		loca.u32(glyf.length);
		writeGlyph(glyf, defaultOutline(glyph).contours);
		glyf.align(4);
	}
	loca.u32(glyf.length);
	return { glyf: glyf.toUint8Array(), loca: loca.toUint8Array() };
}

/**
 * The Hershey fonts are in the public domain, but their distribution asks that these
 * acknowledgements travel with the font data, so every exported font carries them.
 */
export const HERSHEY_ACKNOWLEDGEMENT =
	'The Hershey Fonts were originally created by Dr. A. V. Hershey while working at the ' +
	'U. S. National Bureau of Standards. The format of the font data was originally created by ' +
	'James Hurt, Cognition, Inc.';

/** Records in the name table, all written for Windows in US English. */
function makeNames(familyName: string): Map<number, string> {
	const family = familyName.trim() || 'Hershey';
	const postScriptFamily = family.replace(/[^A-Za-z0-9-]/g, '').slice(0, 50) || 'Hershey';
	const names = new Map<number, string>([
		[0, HERSHEY_ACKNOWLEDGEMENT], // copyright notice
		[1, family],
		[2, 'Regular'],
		[3, `${postScriptFamily}-Regular;1.000`],
		[4, `${family} Regular`],
		[5, 'Version 1.000'],
		[6, `${postScriptFamily}-Regular`],
		[10, 'Made with the Hershey vector font exporter, drawing each stroke with a round pen.'],
		[13, `Public domain. ${HERSHEY_ACKNOWLEDGEMENT}`], // license description
		[
			14,
			'https://github.com/ferrybig/hersey-vector-font-exporter/blob/master/hershey/README.md',
		],
		[25, postScriptFamily], // variations PostScript name prefix
		[WEIGHT_AXIS_NAME_ID, 'Weight'],
	]);
	Object.values(WEIGHT_NAMES).forEach((name, i) => {
		names.set(FIRST_INSTANCE_NAME_ID + i, name);
	});
	return names;
}

function makeName(names: Map<number, string>): Uint8Array {
	const ids = [...names.keys()].sort((a, b) => a - b);
	const strings = new BinaryWriter();
	const records = new BinaryWriter();
	for (const id of ids) {
		const text = names.get(id) ?? '';
		const offset = strings.length;
		// UTF-16BE, which JavaScript strings already are code unit by code unit.
		for (let i = 0; i < text.length; i++) strings.u16(text.charCodeAt(i));
		records
			.u16(3) // Windows
			.u16(1) // Unicode BMP
			.u16(0x409) // English (United States)
			.u16(id)
			.u16(strings.length - offset)
			.u16(offset);
	}
	return new BinaryWriter()
		.u16(0)
		.u16(ids.length)
		.u16(6 + records.length)
		.write(records.toUint8Array())
		.write(strings.toUint8Array())
		.toUint8Array();
}

function makePost(monospace: boolean): Uint8Array {
	return new BinaryWriter()
		.u32(0x00030000) // version 3: no glyph names
		.fixed(0) // italicAngle
		.i16(-75) // underlinePosition
		.i16(50) // underlineThickness
		.u32(monospace ? 1 : 0) // isFixedPitch
		.u32(0)
		.u32(0)
		.u32(0)
		.u32(0)
		.toUint8Array();
}

function makeFvar(): Uint8Array {
	const weights = Object.keys(WEIGHT_NAMES).map(Number);
	const w = new BinaryWriter()
		.u16(1)
		.u16(0)
		.u16(16) // axesArrayOffset
		.u16(2) // reserved
		.u16(1) // axisCount
		.u16(20) // axisSize
		.u16(weights.length) // instanceCount
		.u16(4 + 4) // instanceSize: one coordinate, no PostScript name
		.tag('wght')
		.fixed(MIN_WEIGHT)
		.fixed(DEFAULT_WEIGHT)
		.fixed(MAX_WEIGHT)
		.u16(0)
		.u16(WEIGHT_AXIS_NAME_ID);
	weights.forEach((weight, i) => {
		w.u16(FIRST_INSTANCE_NAME_ID + i)
			.u16(0)
			.fixed(weight);
	});
	return w.toUint8Array();
}

function makeAvar(): Uint8Array {
	const weights = Object.keys(WEIGHT_NAMES).map(Number);
	const w = new BinaryWriter().u16(1).u16(0).u16(0).u16(1).u16(weights.length);
	for (const weight of weights) w.f2dot14(defaultNormalize(weight)).f2dot14(penNormalize(weight));
	return w.toUint8Array();
}

/**
 * Packs deltas as the gvar and cvar tables want them: runs of up to 64 values that are all zero,
 * all bytes or all words.
 */
function packDeltas(w: BinaryWriter, deltas: number[]) {
	const isByte = (v: number) => v >= -128 && v <= 127;
	let i = 0;
	while (i < deltas.length) {
		let j = i;
		if (deltas[i] === 0) {
			while (j < deltas.length && j - i < 64 && deltas[j] === 0) j++;
			w.u8(0x80 | (j - i - 1));
		} else if (isByte(deltas[i])) {
			while (j < deltas.length && j - i < 64 && deltas[j] !== 0 && isByte(deltas[j])) j++;
			w.u8(j - i - 1);
			for (let k = i; k < j; k++) w.i8(deltas[k]);
		} else {
			while (j < deltas.length && j - i < 64 && !isByte(deltas[j])) j++;
			w.u8(0x40 | (j - i - 1));
			for (let k = i; k < j; k++) w.i16(deltas[k]);
		}
		i = j;
	}
}

/** The point positions a variation moves: the outline, then the four phantom points. */
function variationPoints(outline: GlyphOutline): { x: number; y: number }[] {
	return [
		...outline.contours.flat(),
		{ x: 0, y: 0 }, // origin
		{ x: outline.advanceWidth, y: 0 }, // advance
		{ x: 0, y: 0 }, // vertical origin and advance: unused
		{ x: 0, y: 0 },
	];
}

/** The non-default masters, in the order of gvar's shared tuples and HVAR's regions. */
const VARIATIONS = [
	{ master: MASTERS.indexOf(MIN_WEIGHT), peak: -1 },
	{ master: MASTERS.indexOf(MAX_WEIGHT), peak: 1 },
];

function makeGvar(glyphs: FontGlyph[]): Uint8Array {
	const data = new BinaryWriter();
	const offsets: number[] = [];
	for (const glyph of glyphs) {
		offsets.push(data.length);
		const base = variationPoints(defaultOutline(glyph));
		const tuples = VARIATIONS.map(({ master }) => {
			const points = variationPoints(glyph.masters[master]);
			if (points.length !== base.length) throw new Error('Masters do not match');
			const deltas = new BinaryWriter();
			packDeltas(
				deltas,
				points.map((p, i) => p.x - base[i].x),
			);
			packDeltas(
				deltas,
				points.map((p, i) => p.y - base[i].y),
			);
			const moves = points.some((p, i) => p.x !== base[i].x || p.y !== base[i].y);
			return { deltas: deltas.toUint8Array(), moves };
		});
		if (!tuples.some((t) => t.moves)) continue;
		const headerSize = 4 + 4 * tuples.length;
		data.u16(0x8000 | tuples.length); // SHARED_POINT_NUMBERS
		data.u16(headerSize); // offset to the serialized data
		tuples.forEach((t, i) => {
			data.u16(t.deltas.length).u16(i); // shared tuple i
		});
		data.u8(0); // shared point numbers: all points
		for (const t of tuples) data.write(t.deltas);
		data.align(2);
	}
	offsets.push(data.length);
	const sharedTuplesOffset = 20 + 4 * offsets.length;
	const w = new BinaryWriter()
		.u16(1)
		.u16(0)
		.u16(1) // axisCount
		.u16(VARIATIONS.length) // sharedTupleCount
		.u32(sharedTuplesOffset)
		.u16(glyphs.length)
		.u16(1) // flags: 32-bit offsets
		.u32(sharedTuplesOffset + 2 * VARIATIONS.length);
	for (const offset of offsets) w.u32(offset);
	for (const { peak } of VARIATIONS) w.f2dot14(peak);
	return w.write(data.toUint8Array()).toUint8Array();
}

/** Advance width variations, so layout does not need to apply gvar to every glyph. */
function makeHvar(glyphs: FontGlyph[]): Uint8Array {
	const storeOffset = 20;
	const regionList = new BinaryWriter().u16(1).u16(VARIATIONS.length);
	for (const { peak } of VARIATIONS) {
		regionList.f2dot14(Math.min(0, peak)).f2dot14(peak).f2dot14(Math.max(0, peak));
	}
	const itemData = new BinaryWriter()
		.u16(glyphs.length) // itemCount: one per glyph id, as no mapping is given
		.u16(VARIATIONS.length) // wordDeltaCount: every delta is 16 bits
		.u16(VARIATIONS.length);
	VARIATIONS.forEach((_, i) => {
		itemData.u16(i);
	});
	for (const glyph of glyphs) {
		const base = defaultOutline(glyph).advanceWidth;
		for (const { master } of VARIATIONS)
			itemData.i16(glyph.masters[master].advanceWidth - base);
	}
	const storeHeaderSize = 2 + 4 + 2 + 4;
	return new BinaryWriter()
		.u16(1)
		.u16(0)
		.u32(storeOffset)
		.u32(0) // advanceWidthMapping: glyph ids are item indices
		.u32(0) // lsbMapping
		.u32(0) // rsbMapping
		.u16(1) // ItemVariationStore format
		.u32(storeHeaderSize)
		.u16(1) // itemVariationDataCount
		.u32(storeHeaderSize + regionList.length)
		.write(regionList.toUint8Array())
		.write(itemData.toUint8Array())
		.toUint8Array();
}

/** Style attributes, which tell apps how the named instances relate. */
function makeStat(): Uint8Array {
	const weights = Object.keys(WEIGHT_NAMES).map(Number);
	const designAxesOffset = 20;
	const axisValueOffsetsOffset = designAxesOffset + 8;
	const w = new BinaryWriter()
		.u16(1)
		.u16(1)
		.u16(8) // designAxisSize
		.u16(1) // designAxisCount
		.u32(designAxesOffset)
		.u16(weights.length) // axisValueCount
		.u32(axisValueOffsetsOffset)
		.u16(2) // elidedFallbackNameID: Regular
		.tag('wght')
		.u16(WEIGHT_AXIS_NAME_ID)
		.u16(0); // axisOrdering
	weights.forEach((_, i) => {
		w.u16(2 * weights.length + 12 * i);
	});
	weights.forEach((weight, i) => {
		w.u16(1) // format 1: a name for one value
			.u16(0) // axisIndex
			.u16(weight === DEFAULT_WEIGHT ? 0x2 : 0) // ELIDABLE_AXIS_VALUE_NAME for Regular
			.u16(FIRST_INSTANCE_NAME_ID + i)
			.fixed(weight);
	});
	return w.toUint8Array();
}

/**
 * Kerning as a GPOS 'kern' feature: one lookup of glyph pairs, each adjusting the first glyph's
 * advance. The feature is listed for every script, so it applies whatever the text's language.
 */
function makeGpos(glyphs: FontGlyph[], pairs: KerningPair[]): Uint8Array {
	const glyphIds = new Map<number, number>();
	glyphs.forEach((glyph, id) => {
		if (glyph.codePoint !== undefined) glyphIds.set(glyph.codePoint, id);
	});
	const byFirst = new Map<number, { second: number; value: number }[]>();
	for (const pair of pairs.slice(0, MAX_KERNING_PAIRS)) {
		const first = glyphIds.get(pair.left);
		const second = glyphIds.get(pair.right);
		const value = Math.round(pair.adjustment * SCALE);
		if (first === undefined || second === undefined || value === 0) continue;
		const set = byFirst.get(first) ?? [];
		set.push({ second, value });
		byFirst.set(first, set);
	}
	const firsts = [...byFirst.keys()].sort((a, b) => a - b);

	// PairPos format 1: a coverage table of first glyphs, then a set of pairs for each.
	const pairPos = new BinaryWriter();
	const headerSize = 10 + 2 * firsts.length;
	pairPos
		.u16(1) // posFormat
		.u16(headerSize) // coverageOffset: right after this header
		.u16(0x0004) // valueFormat1: X_ADVANCE
		.u16(0) // valueFormat2: nothing
		.u16(firsts.length);
	let offset = headerSize + 4 + 2 * firsts.length;
	const sets = firsts.map((first) =>
		(byFirst.get(first) ?? []).sort((a, b) => a.second - b.second),
	);
	for (const set of sets) {
		pairPos.u16(offset);
		offset += 2 + 4 * set.length;
	}
	pairPos.u16(1).u16(firsts.length); // coverage format 1
	for (const first of firsts) pairPos.u16(first);
	for (const set of sets) {
		pairPos.u16(set.length);
		for (const { second, value } of set) pairPos.u16(second).i16(value);
	}
	if (pairPos.length > 0xffff) throw new Error('Too many kerning pairs');

	const scripts = ['DFLT', 'cyrl', 'grek', 'latn'];
	const scriptList = new BinaryWriter().u16(scripts.length);
	// Every script record points at the same Script table, right after the records.
	for (const tag of scripts) scriptList.tag(tag).u16(2 + 6 * scripts.length);
	scriptList
		.u16(4) // defaultLangSysOffset
		.u16(0) // langSysCount
		.u16(0) // lookupOrderOffset
		.u16(0xffff) // requiredFeatureIndex: none
		.u16(1)
		.u16(0); // feature 0: kern
	const featureList = new BinaryWriter()
		.u16(1)
		.tag('kern')
		.u16(8)
		.u16(0) // featureParamsOffset
		.u16(1)
		.u16(0); // lookup 0
	const lookupList = new BinaryWriter()
		.u16(1)
		.u16(4)
		.u16(2) // lookupType: pair adjustment
		.u16(0) // lookupFlag
		.u16(1)
		.u16(8) // the subtable, right after this lookup
		.write(pairPos.toUint8Array());
	const scriptListOffset = 10;
	const featureListOffset = scriptListOffset + scriptList.length;
	const lookupListOffset = featureListOffset + featureList.length;
	return new BinaryWriter()
		.u16(1)
		.u16(0)
		.u16(scriptListOffset)
		.u16(featureListOffset)
		.u16(lookupListOffset)
		.write(scriptList.toUint8Array())
		.write(featureList.toUint8Array())
		.write(lookupList.toUint8Array())
		.toUint8Array();
}

function writeSfnt(tables: Record<string, Uint8Array>): Uint8Array<ArrayBuffer> {
	const tags = Object.keys(tables).sort();
	const searchPower = 2 ** Math.floor(Math.log2(tags.length));
	const w = new BinaryWriter()
		.u32(0x00010000) // TrueType outlines
		.u16(tags.length)
		.u16(searchPower * 16)
		.u16(Math.log2(searchPower))
		.u16(tags.length * 16 - searchPower * 16);
	let offset = 12 + 16 * tags.length;
	let headOffset = 0;
	for (const tag of tags) {
		const data = tables[tag];
		if (tag === 'head') headOffset = offset;
		w.tag(tag).u32(tableChecksum(data)).u32(offset).u32(data.length);
		offset += Math.ceil(data.length / 4) * 4;
	}
	for (const tag of tags) w.write(tables[tag]).align(4);
	const font = w.toUint8Array();
	// The head table's checksumAdjustment makes the whole font sum to a magic number.
	const adjustment = (0xb1b0afba - tableChecksum(font) + 0x100000000) % 0x100000000;
	new DataView(font.buffer).setUint32(headOffset + 8, adjustment);
	return font;
}
