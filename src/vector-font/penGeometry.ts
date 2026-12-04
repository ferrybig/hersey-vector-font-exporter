/**
 * Draws Hershey pen strokes as overlapping contours: a rectangle per segment and a circle per
 * vertex, which gives round caps and joins. Every contour winds the same way, so with the nonzero
 * fill rule (the default for both SVG and fonts) the renderer paints their union; there is no
 * need to compute that union ourselves.
 *
 * The geometry does not depend on the direction of the y axis: mirroring it reverses every
 * contour, which keeps them all winding the same way.
 */

/** The drawing commands shared by opentype.js's Path and SvgPathPen. */
export interface Pen {
	moveTo(x: number, y: number): void;
	lineTo(x: number, y: number): void;
	curveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
	close(): void;
}

export interface PenPoint {
	x: number;
	y: number;
}

/** Magic number to approximate a quarter circle with a cubic Bézier curve. */
const KAPPA = 0.5522847498;

function signedArea(points: PenPoint[]): number {
	let area = 0;
	for (let i = 0; i < points.length; i++) {
		const a = points[i];
		const b = points[(i + 1) % points.length];
		area += a.x * b.y - b.x * a.y;
	}
	return area / 2;
}

/** Draws one pen-down stroke. A stroke of a single point is drawn as a dot. */
export function drawStroke(pen: Pen, points: PenPoint[], radius: number) {
	if (radius <= 0) return;
	for (let i = 1; i < points.length; i++) {
		const p1 = points[i - 1];
		const p2 = points[i];
		const dx = p2.x - p1.x;
		const dy = p2.y - p1.y;
		const length = Math.hypot(dx, dy);
		if (length === 0) continue;
		const nx = (-dy / length) * radius;
		const ny = (dx / length) * radius;
		const rect: PenPoint[] = [
			{ x: p1.x + nx, y: p1.y + ny },
			{ x: p1.x - nx, y: p1.y - ny },
			{ x: p2.x - nx, y: p2.y - ny },
			{ x: p2.x + nx, y: p2.y + ny },
		];
		// Same winding as drawCircle: positive signed area.
		if (signedArea(rect) < 0) rect.reverse();
		pen.moveTo(rect[0].x, rect[0].y);
		for (let j = 1; j < rect.length; j++) pen.lineTo(rect[j].x, rect[j].y);
		pen.close();
	}
	for (const p of points) {
		drawCircle(pen, p, radius);
	}
}

function drawCircle(pen: Pen, { x, y }: PenPoint, r: number) {
	const k = r * KAPPA;
	// From +x towards +y: positive signed area, like the rectangles.
	pen.moveTo(x + r, y);
	pen.curveTo(x + r, y + k, x + k, y + r, x, y + r);
	pen.curveTo(x - k, y + r, x - r, y + k, x - r, y);
	pen.curveTo(x - r, y - k, x - k, y - r, x, y - r);
	pen.curveTo(x + k, y - r, x + r, y - k, x + r, y);
	pen.close();
}

/** Collects drawing commands as an SVG path `d` attribute. */
export class SvgPathPen implements Pen {
	d = '';
	private static n(value: number): string {
		return String(Math.round(value * 1000) / 1000);
	}
	moveTo(x: number, y: number) {
		this.d += `M${SvgPathPen.n(x)} ${SvgPathPen.n(y)}`;
	}
	lineTo(x: number, y: number) {
		this.d += `L${SvgPathPen.n(x)} ${SvgPathPen.n(y)}`;
	}
	curveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
		const n = SvgPathPen.n;
		this.d += `C${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)} ${n(x)} ${n(y)}`;
	}
	close() {
		this.d += 'Z';
	}
}
