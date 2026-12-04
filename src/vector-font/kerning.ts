import { type ParsedPathNode, parsedPathToStrokes, parsePath } from './parser';

/**
 * Kerning from the shapes of the glyphs, in Hershey units.
 *
 * Each glyph's centre line is cut into horizontal bands, and for each band we note where its
 * leftmost and rightmost ink is. Two glyphs set side by side are as close as their nearest
 * band. Glyphs with straight sides, like H, are as close as their side bearings allow: that is
 * the spacing the font's designer chose. Pairs whose shapes leave more room, like AV, LT or T.,
 * move closer until their nearest band is that close too.
 *
 * Kerning works on the centre line, so it holds at every weight: a thicker pen widens a glyph's
 * ink and its advance by the same amount, keeping the distance between centre lines.
 */

/** Height of a band, in Hershey units: the em is 32 units. */
const BAND = 1;
/**
 * How many bands a glyph's edge also counts in above and below: ink that is near diagonally
 * keeps its distance too, so a period does not slide all the way under a T.
 */
const REACH = 2;
/**
 * How much of the extra room a pair closes. Closing all of it makes pairs like AV and LT touch
 * as tightly as HH, which looks too tight: about half matches how text fonts are kerned.
 */
const STRENGTH = 0.5;
/** Adjustments smaller than this are not worth storing. */
const MIN_KERN = 1;
/** No pair moves closer than this fraction of the narrower glyph's advance. */
const MAX_KERN_FRACTION = 0.25;

/** Letters of the scripts that are kerned; CJK is set in even cells and is left alone. */
const KERNED_LETTER = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]$/u;
/** Punctuation that is kerned against letters, as in T. or "A. */
const KERNED_PUNCTUATION = new Set([...'.,:;!?\'"‘’‚“”„«»‹›-–—)(][']);

/**
 * Whether a pair is kerned: two letters, or a letter and punctuation. Symbols, digits (which are
 * usually meant to line up in columns) and pairs of punctuation keep their own spacing.
 */
function isKernedPair(left: number, right: number): boolean {
	const l = String.fromCodePoint(left);
	const r = String.fromCodePoint(right);
	const lLetter = KERNED_LETTER.test(l);
	const rLetter = KERNED_LETTER.test(r);
	return (
		(lLetter && rLetter) ||
		(lLetter && KERNED_PUNCTUATION.has(r)) ||
		(rLetter && KERNED_PUNCTUATION.has(l))
	);
}

export interface KerningGlyph {
	codePoint: number;
	value: string;
}

export interface KerningPair {
	left: number;
	right: number;
	/** Added to the left glyph's advance, in Hershey units; negative moves the pair closer. */
	adjustment: number;
}

interface Profile {
	/** Advance of the centre line: the distance between the side bearings. */
	width: number;
	/** Per band, the leftmost and rightmost ink, relative to the left bearing; NaN if empty. */
	left: Float64Array;
	right: Float64Array;
	/** Side bearings: the room between the ink and the edges of the advance. */
	leftBearing: number;
	rightBearing: number;
}

function strokesOf(value: string): { left: number; right: number; strokes: ParsedPathNode[][] } {
	const parsed = parsePath(value);
	return { left: parsed.x, right: parsed.y, strokes: parsedPathToStrokes(parsed.nodes) };
}

function makeProfile(value: string, top: number, bands: number): Profile | null {
	const { left, right, strokes } = strokesOf(value);
	const minX = new Float64Array(bands).fill(Number.POSITIVE_INFINITY);
	const maxX = new Float64Array(bands).fill(Number.NEGATIVE_INFINITY);
	const mark = (band: number, x: number) => {
		if (band < 0 || band >= bands) return;
		minX[band] = Math.min(minX[band], x - left);
		maxX[band] = Math.max(maxX[band], x - left);
	};
	const bandOf = (y: number) => Math.floor((y - top) / BAND);
	let hasInk = false;
	for (const stroke of strokes) {
		for (const p of stroke) {
			mark(bandOf(p.y), p.x);
			hasInk = true;
		}
		for (let i = 1; i < stroke.length; i++) {
			const a = stroke[i - 1];
			const b = stroke[i];
			if (a.y === b.y) continue; // both ends are marked already
			// Where the segment crosses each band boundary between its ends.
			const low = Math.min(a.y, b.y);
			const high = Math.max(a.y, b.y);
			for (let band = bandOf(low); band <= bandOf(high); band++) {
				for (const y of [top + band * BAND, top + (band + 1) * BAND]) {
					if (y < low || y > high) continue;
					const x = a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
					mark(band, x);
					if (y === top + band * BAND) mark(band - 1, x);
				}
			}
		}
	}
	if (!hasInk) return null;

	const reachLeft = new Float64Array(bands).fill(Number.NaN);
	const reachRight = new Float64Array(bands).fill(Number.NaN);
	for (let band = 0; band < bands; band++) {
		let l = Number.POSITIVE_INFINITY;
		let r = Number.NEGATIVE_INFINITY;
		for (let k = Math.max(0, band - REACH); k <= Math.min(bands - 1, band + REACH); k++) {
			l = Math.min(l, minX[k]);
			r = Math.max(r, maxX[k]);
		}
		if (Number.isFinite(l)) {
			reachLeft[band] = l;
			reachRight[band] = r;
		}
	}
	const width = right - left;
	return {
		width,
		left: reachLeft,
		right: reachRight,
		leftBearing: Math.min(...minX.filter(Number.isFinite)),
		rightBearing: width - Math.max(...maxX.filter(Number.isFinite)),
	};
}

/** The kerning pairs of a font, strongest first. */
export function computeKerning(glyphs: KerningGlyph[]): KerningPair[] {
	let top = Number.POSITIVE_INFINITY;
	let bottom = Number.NEGATIVE_INFINITY;
	for (const glyph of glyphs) {
		for (const stroke of strokesOf(glyph.value).strokes) {
			for (const p of stroke) {
				top = Math.min(top, p.y);
				bottom = Math.max(bottom, p.y);
			}
		}
	}
	if (!Number.isFinite(top)) return [];
	const bands = Math.floor((bottom - top) / BAND) + 1;
	const profiles = glyphs
		.map((glyph) => ({
			codePoint: glyph.codePoint,
			profile: makeProfile(glyph.value, top, bands),
		}))
		.filter((g): g is { codePoint: number; profile: Profile } => g.profile !== null);

	const pairs: KerningPair[] = [];
	for (const l of profiles) {
		for (const r of profiles) {
			if (!isKernedPair(l.codePoint, r.codePoint)) continue;
			const natural = l.profile.rightBearing + r.profile.leftBearing;
			let closest = Number.POSITIVE_INFINITY;
			for (let band = 0; band < bands; band++) {
				const gap = l.profile.width - l.profile.right[band] + r.profile.left[band];
				if (gap < closest) closest = gap; // NaN (an empty band) never compares smaller
			}
			if (!Number.isFinite(closest)) continue; // no band in common: nothing to line up
			const limit = MAX_KERN_FRACTION * Math.min(l.profile.width, r.profile.width);
			const adjustment = Math.max(-limit, STRENGTH * (natural - closest));
			if (adjustment <= -MIN_KERN) {
				pairs.push({ left: l.codePoint, right: r.codePoint, adjustment });
			}
		}
	}
	return pairs.sort((a, b) => a.adjustment - b.adjustment);
}
