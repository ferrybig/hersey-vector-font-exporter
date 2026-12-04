/**
 * Draws Hershey pen strokes as overlapping contours: a rectangle per segment and a circle per
 * vertex, which gives round caps and joins. Every contour winds the same way, so with the nonzero
 * fill rule (the default for both SVG and fonts) the renderer paints their union; there is no
 * need to compute that union ourselves.
 *
 * The contours are TrueType quadratic outlines, so the preview shows exactly what the font
 * contains. Every point is a centre-line point plus the pen radius times a vector that does not
 * depend on the radius, so the outlines of two pen sizes interpolate exactly: that is what makes
 * the variable font's weight axis possible.
 *
 * The geometry does not depend on the direction of the y axis: mirroring it reverses every
 * contour, which keeps them all winding the same way.
 */

export interface PenPoint {
	x: number;
	y: number;
}

/** A contour point; off-curve points are quadratic control points. */
export interface ContourPoint extends PenPoint {
	onCurve: boolean;
}

export type Contour = ContourPoint[];

/**
 * A circle as 8 quadratic curves given only by their off-curve points: TrueType puts an implied
 * on-curve point halfway between two off-curve points, and those midpoints lie on the circle.
 * The curves stray at most 0.03% of the radius from a true circle.
 */
const CIRCLE_POINTS = 8;
const CIRCLE_CONTROL_RADIUS = 1 / Math.cos(Math.PI / CIRCLE_POINTS);

function signedArea(points: PenPoint[]): number {
	let area = 0;
	for (let i = 0; i < points.length; i++) {
		const a = points[i];
		const b = points[(i + 1) % points.length];
		area += a.x * b.y - b.x * a.y;
	}
	return area / 2;
}

/**
 * The contours of one pen-down stroke, all with a positive signed area (counter-clockwise when y
 * points up). A stroke of a single point is drawn as a dot. The number and order of the points
 * depends only on the centre line, never on the radius.
 */
export function strokeContours(points: PenPoint[], radius: number): Contour[] {
	const contours: Contour[] = [];
	for (let i = 1; i < points.length; i++) {
		const p1 = points[i - 1];
		const p2 = points[i];
		const dx = p2.x - p1.x;
		const dy = p2.y - p1.y;
		const length = Math.hypot(dx, dy);
		if (length === 0) continue;
		const nx = (-dy / length) * radius;
		const ny = (dx / length) * radius;
		const rect: Contour = [
			{ x: p1.x + nx, y: p1.y + ny, onCurve: true },
			{ x: p1.x - nx, y: p1.y - ny, onCurve: true },
			{ x: p2.x - nx, y: p2.y - ny, onCurve: true },
			{ x: p2.x + nx, y: p2.y + ny, onCurve: true },
		];
		// The sign does not depend on the radius, so this never changes the point order between
		// pen sizes.
		if (signedArea(rect) < 0) rect.reverse();
		contours.push(rect);
	}
	for (const p of points) {
		contours.push(circleContour(p, radius));
	}
	return contours;
}

function circleContour({ x, y }: PenPoint, radius: number): Contour {
	const r = radius * CIRCLE_CONTROL_RADIUS;
	const contour: Contour = [];
	// Counter-clockwise from just above +x, like the rectangles.
	for (let i = 0; i < CIRCLE_POINTS; i++) {
		const angle = ((i + 0.5) * 2 * Math.PI) / CIRCLE_POINTS;
		contour.push({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle), onCurve: false });
	}
	return contour;
}

/** The contours as an SVG path `d` attribute, filling the same area as the font would. */
export function contoursToSvgPath(contours: Contour[]): string {
	const n = (value: number) => String(Math.round(value * 1000) / 1000);
	const pt = (p: PenPoint) => `${n(p.x)} ${n(p.y)}`;
	const mid = (a: PenPoint, b: PenPoint): PenPoint => ({
		x: (a.x + b.x) / 2,
		y: (a.y + b.y) / 2,
	});
	let d = '';
	for (const contour of contours) {
		if (contour.length === 0) continue;
		// Start on the curve: at an on-curve point, or the implied one before the first point.
		const startIndex = contour.findIndex((p) => p.onCurve);
		const start =
			startIndex >= 0 ? contour[startIndex] : mid(contour[contour.length - 1], contour[0]);
		const rotated =
			startIndex >= 0
				? [...contour.slice(startIndex + 1), ...contour.slice(0, startIndex)]
				: contour;
		d += `M${pt(start)}`;
		let control: PenPoint | null = null;
		for (const p of [...rotated, { ...start, onCurve: true }]) {
			if (p.onCurve) {
				d += control ? `Q${pt(control)} ${pt(p)}` : `L${pt(p)}`;
				control = null;
			} else {
				if (control) d += `Q${pt(control)} ${pt(mid(control, p))}`;
				control = p;
			}
		}
		d += 'Z';
	}
	return d;
}
