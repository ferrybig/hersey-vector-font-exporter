import { type Outline, unionOutlines } from "./outline";
import type { Point } from "./point";
export type Stroke = Point[];

export interface StrokeToOutlineOptions {
	strokeWidth: number;
	lineJoin?: "butt" | "miter" | "bevel" | "round";
	lineCap?: "butt" | "square" | "round";
	lineStartCap?: "butt" | "square" | "round";
	lineEndCap?: "butt" | "square" | "round";
	miterLimit?: number;
}

function assertNever(x: never): never {
	throw new Error(`Unexpected object: ${x}`);
}

export function strokeToOutlineShapes(
	stroke: Stroke,
	{
		strokeWidth,
		lineJoin = "miter",
		lineCap = "butt",
		miterLimit = 400,
		lineEndCap = lineCap,
		lineStartCap = lineCap,
	}: StrokeToOutlineOptions,
): Outline[] {
	if (stroke.length < 2) {
		throw new Error("strokeToOutline: stroke must have at least 2 points");
	}
	var baseOutlines: Outline[] = [];
	for (let i = 1; i < stroke.length; i++) {
		const p1 = stroke[i - 1];
		const p2 = stroke[i];
		// Create a rectangle for the line segment
		const dx = p2.x - p1.x;
		const dy = p2.y - p1.y;
		const length = Math.sqrt(dx * dx + dy * dy);
		if (length === 0) {
			throw new Error("strokeToOutline: stroke contains zero-length segment");
		}
		const ux = (dx / length) * (strokeWidth / 2);
		const uy = (dy / length) * (strokeWidth / 2);

		const outline: Outline = [
			{ x: p1.x - uy, y: p1.y + ux },
			{ x: p1.x + uy, y: p1.y - ux },
			{ x: p2.x + uy, y: p2.y - ux },
			{ x: p2.x - uy, y: p2.y + ux },
		];
		baseOutlines.push(outline);
	}
	for (let i = 0; i < stroke.length; i++) {
		const style =
			i === 0 ? lineStartCap :
			i === stroke.length - 1 ? lineEndCap :
			lineJoin;
		switch (style) {
			case "butt":
				// No extension needed
				break;
			case "square": {
				// Extend the line segment by half the stroke width
				const p1 = stroke[i === 0 ? 0 : i - 1];
				const p2 = stroke[i === 0 ? 1 : i];
				const dx = p2.x - p1.x;
				const dy = p2.y - p1.y;
				const length = Math.sqrt(dx * dx + dy * dy);
				const ex = (dx / length) * (strokeWidth / 2);
				const ey = (dy / length) * (strokeWidth / 2);
				if (i === 0) {
					baseOutlines[0][0].x -= ex;
					baseOutlines[0][0].y -= ey;
					baseOutlines[0][1].x -= ex;
					baseOutlines[0][1].y -= ey;
				} else {
					const lastOutline = baseOutlines[baseOutlines.length - 1];
					lastOutline[2].x += ex;
					lastOutline[2].y += ey;
					lastOutline[3].x += ex;
					lastOutline[3].y += ey;
				}
				break;
			}
			case "bevel":
			case "miter": {
				// Create a triangle (bevel) or quadrilateral (miter) to fill the corner between segments
				const p0 = stroke[i - 1];
				const p1 = stroke[i];
				const p2 = stroke[i + 1];

				const dx1 = p1.x - p0.x;
				const dy1 = p1.y - p0.y;
				const len1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
				const nx1 = (-dy1 / len1) * (strokeWidth / 2);
				const ny1 = (dx1 / len1) * (strokeWidth / 2);

				const dx2 = p2.x - p1.x;
				const dy2 = p2.y - p1.y;
				const len2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
				const nx2 = (-dy2 / len2) * (strokeWidth / 2);
				const ny2 = (dx2 / len2) * (strokeWidth / 2);

				// Determine turn direction using cross product
				const crossProduct = dx1 * dy2 - dy1 * dx2;
				const isCounterClockwise = crossProduct < 0;

				// For counter-clockwise turns, use outer (positive normal) edges
				// For clockwise turns, use inner (negative normal) edges
				const edge1_seg1 = isCounterClockwise
					? { x: p1.x + nx1, y: p1.y + ny1 }
					: { x: p1.x - nx1, y: p1.y - ny1 };
				const edge2_seg2 = isCounterClockwise
					? { x: p1.x + nx2, y: p1.y + ny2 }
					: { x: p1.x - nx2, y: p1.y - ny2 };

				// Check if the edges are different (there's an actual corner)
				const dx = edge1_seg1.x - edge2_seg2.x;
				const dy = edge1_seg1.y - edge2_seg2.y;
				const cornerSize = Math.sqrt(dx * dx + dy * dy);
				if (cornerSize <= 0.001) break;

				const corner =
					isCounterClockwise ? [edge1_seg1, p1, edge2_seg2] :
					[edge2_seg2, p1, edge1_seg1];

				baseOutlines.push(corner);
				if (style !== "miter") break;

				// Calculate miter point - find where the two edge lines intersect
				// edge1_seg1 line extends along segment 1's direction
				// edge2_seg2 line extends along segment 2's direction
				const ux1 = dx1 / len1;
				const uy1 = dy1 / len1;
				const ux2 = dx2 / len2;
				const uy2 = dy2 / len2;

				// Solve: edge1_seg1 + s * (ux1, uy1) = edge2_seg2 + t * (ux2, uy2)
				// edge1_seg1.x + s * ux1 = edge2_seg2.x + t * ux2
				// edge1_seg1.y + s * uy1 = edge2_seg2.y + t * uy2
				// Rearrange: s * ux1 - t * ux2 = edge2_seg2.x - edge1_seg1.x
				//            s * uy1 - t * uy2 = edge2_seg2.y - edge1_seg1.y
				const det = ux1 * uy2 - ux2 * uy1;


				if (Math.abs(det) <= 0.001) break;
				const dx_edge = edge2_seg2.x - edge1_seg1.x;
				const dy_edge = edge2_seg2.y - edge1_seg1.y;
				const s = (dx_edge * uy2 - dy_edge * ux2) / det;

				const miterPoint = {
					x: edge1_seg1.x + s * ux1,
					y: edge1_seg1.y + s * uy1
				};

				// Calculate miter length (distance from junction to miter point)
				const miterLength = Math.sqrt(
					(miterPoint.x - p1.x) ** 2 + (miterPoint.y - p1.y) ** 2
				);
				if (miterLength <= 0.001 || miterLength > miterLimit * (strokeWidth / 2)) break;
				corner.push(miterPoint);
				break;
			}
			case "round": {
				const segments = 8;
				const angleStep = (Math.PI * 2) / segments;
				const center = stroke[i];
				const capPoints: Point[] = [];
				for (let s = 0; s < segments; s++) {
					const angle = s * angleStep;
					capPoints.push({
						x: center.x + (strokeWidth / 2) * Math.cos(angle),
						y: center.y + (strokeWidth / 2) * Math.sin(angle),
					});
				}
				baseOutlines.push(capPoints);
				break;
			}
			default:
				assertNever(style);
		}
	}

	if (baseOutlines.length < 1) {
		throw new Error("strokeToOutline: stroke must have at least 1 valid segment");
	}
	return baseOutlines;
}

export function strokeToOutline(
	stroke: Stroke,
	options: StrokeToOutlineOptions,
): Outline[] {
	const strokeToOutlines = strokeToOutlineShapes(stroke, options);
	const outlines = unionOutlines(strokeToOutlines);
	return outlines;
}

export const _test = import.meta.env.PROD
	? {}
	: {
		strokeToOutlineShapes
	};