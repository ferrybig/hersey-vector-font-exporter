import opentype from 'opentype.js';
import type { Glyph } from '../state/types';
import { type ParsedPathNode, parsePath } from './parser';

/** Hershey occidental fonts are drawn on a grid of roughly -16..16, with y pointing down. */
const HERSHEY_EM = 32;
/** The y coordinate of the baseline in the Hershey roman/italic/script fonts. */
const HERSHEY_BASELINE = 9;
const UNITS_PER_EM = 1000;
const SCALE = UNITS_PER_EM / HERSHEY_EM;
/** Magic number to approximate a quarter circle with a cubic Bézier curve. */
const KAPPA = 0.5522847498;

export interface FontOptions {
	familyName: string;
	styleName?: string;
	/** Pen width in Hershey units, the same value as the render thickness slider. */
	thickness: number;
}

interface FontPoint {
	x: number;
	y: number;
}

/**
 * Splits a parsed Hershey path into its pen-down strokes. A stroke of a single point is a dot.
 */
export function parsedPathToStrokes(nodes: ParsedPathNode[]): ParsedPathNode[][] {
	const strokes: ParsedPathNode[][] = [];
	let current: ParsedPathNode[] = [];
	for (const node of nodes) {
		if (!node.stroke && current.length > 0) {
			strokes.push(current);
			current = [];
		}
		current.push(node);
	}
	if (current.length > 0) strokes.push(current);
	return strokes;
}

function signedArea(points: FontPoint[]): number {
	let area = 0;
	for (let i = 0; i < points.length; i++) {
		const a = points[i];
		const b = points[(i + 1) % points.length];
		area += a.x * b.y - b.x * a.y;
	}
	return area / 2;
}

/**
 * Draws a pen stroke as overlapping contours: one rectangle per segment and one circle per vertex.
 * All contours wind counter-clockwise (the convention for CFF outer contours), so with the
 * nonzero fill rule every renderer paints the union of them, without computing that union.
 */
function drawStroke(path: opentype.Path, points: FontPoint[], radius: number) {
	for (let i = 1; i < points.length; i++) {
		const p1 = points[i - 1];
		const p2 = points[i];
		const dx = p2.x - p1.x;
		const dy = p2.y - p1.y;
		const length = Math.hypot(dx, dy);
		if (length === 0) continue;
		const nx = (-dy / length) * radius;
		const ny = (dx / length) * radius;
		const rect: FontPoint[] = [
			{ x: p1.x + nx, y: p1.y + ny },
			{ x: p1.x - nx, y: p1.y - ny },
			{ x: p2.x - nx, y: p2.y - ny },
			{ x: p2.x + nx, y: p2.y + ny },
		];
		if (signedArea(rect) < 0) rect.reverse();
		path.moveTo(rect[0].x, rect[0].y);
		for (let j = 1; j < rect.length; j++) path.lineTo(rect[j].x, rect[j].y);
		path.close();
	}
	for (const p of points) {
		drawCircle(path, p, radius);
	}
}

function drawCircle(path: opentype.Path, { x, y }: FontPoint, r: number) {
	const k = r * KAPPA;
	// Counter-clockwise in a y-up coordinate system: right, top, left, bottom.
	path.moveTo(x + r, y);
	path.curveTo(x + r, y + k, x + k, y + r, x, y + r);
	path.curveTo(x - k, y + r, x - r, y + k, x - r, y);
	path.curveTo(x - r, y - k, x - k, y - r, x, y - r);
	path.curveTo(x + k, y - r, x + r, y - k, x + r, y);
	path.close();
}

/**
 * Converts one Hershey glyph to an OpenType glyph, or returns null if it has no character mapped.
 * Throws if the Hershey data cannot be parsed.
 */
export function hersheyToFontGlyph(glyph: Glyph, thickness: number): opentype.Glyph | null {
	const codePoint = glyph.character.codePointAt(0);
	if (codePoint === undefined) return null;

	const parsed = parsePath(glyph.value);
	if (parsed.error && parsed.nodes.length === 0) throw parsed.error;
	// parsePath calls the left and right hand side bearings x and y.
	const left = parsed.x;
	const right = parsed.y;
	const radius = thickness / 2;

	// Shift by the pen radius so thicker pens keep the original spacing between strokes.
	const toFont = (node: ParsedPathNode): FontPoint => ({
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
		const fontGlyph = hersheyToFontGlyph(glyph, options.thickness);
		if (!fontGlyph || fontGlyph.unicode === undefined || seen.has(fontGlyph.unicode)) continue;
		seen.add(fontGlyph.unicode);
		fontGlyphs.push(fontGlyph);
	}

	return new opentype.Font({
		familyName: options.familyName,
		styleName: options.styleName ?? 'Regular',
		unitsPerEm: UNITS_PER_EM,
		ascender: Math.round((HERSHEY_BASELINE + HERSHEY_EM / 2) * SCALE),
		descender: -Math.round((HERSHEY_EM / 2 - HERSHEY_BASELINE) * SCALE),
		glyphs: fontGlyphs,
	});
}
