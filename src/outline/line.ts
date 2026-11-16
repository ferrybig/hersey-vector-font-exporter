import { EPSILON } from "./math";
import { areCollinear, type Point, pointsEqual } from "./point";

export type Line = [start: Point, end: Point];
export type LineWithCount = [start: Point, end: Point, occurrences: number];
export type LineWithCountAndStart = [
	Line: LineWithCount,
	searchStartIndex: number,
];

// Helper to check if point is on line segment
function isPointOnSegment(
	point: Point,
	lineStart: Point,
	lineEnd: Point,
): boolean {
	if (!areCollinear(lineStart, point, lineEnd)) return false;

	const minX = Math.min(lineStart.x, lineEnd.x);
	const maxX = Math.max(lineStart.x, lineEnd.x);
	const minY = Math.min(lineStart.y, lineEnd.y);
	const maxY = Math.max(lineStart.y, lineEnd.y);

	return (
		point.x >= minX - EPSILON &&
		point.x <= maxX + EPSILON &&
		point.y >= minY - EPSILON &&
		point.y <= maxY + EPSILON
	);
}

export function linesIntersect(
	p1: Point,
	p2: Point,
	p3: Point,
	p4: Point,
): Point | null {
	// Calculate the direction of the points
	const d1 = (p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x);
	const d2 = (p4.x - p3.x) * (p2.y - p3.y) - (p4.y - p3.y) * (p2.x - p3.x);
	const d3 = (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
	const d4 = (p2.x - p1.x) * (p4.y - p1.y) - (p2.y - p1.y) * (p4.x - p1.x);

	// Check if the lines intersect
	if (
		((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
		((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
	) {
		// Calculate the intersection point
		const a1 = p2.y - p1.y;
		const b1 = p1.x - p2.x;
		const c1 = a1 * p1.x + b1 * p1.y;

		const a2 = p4.y - p3.y;
		const b2 = p3.x - p4.x;
		const c2 = a2 * p3.x + b2 * p3.y;

		const determinant = a1 * b2 - a2 * b1;
		if (determinant === 0) {
			return null; // Lines are parallel
		} else {
			const x = (b2 * c1 - b1 * c2) / determinant;
			const y = (a1 * c2 - a2 * c1) / determinant;
			return { x, y };
		}
	}

	return null;
}

/**
 * Splits two lines at their intersection point and handles overlapping/parallel cases.
 * @param l1 The first line (will be split/modified based on intersection with l2)
 * @param l2 The second line to intersect with l1
 * @returns A tuple of two arrays:
 *   - [0]: Lines that fall within or replace l1's area (modified l1)
 *   - [1]: Newly added lines from l2
 * @param l1
 * @param l2
 */
export function linesSplitAtIntersect(
	l1: LineWithCount,
	l2: LineWithCount,
): [LineWithCount[], LineWithCount[]] {
	if (l1[0].x === l1[1].x && l1[0].y === l1[1].y)
		throw new Error("Invalid l1: " + JSON.stringify(l1));
	if (l2[0].x === l2[1].x && l2[0].y === l2[1].y)
		throw new Error("Invalid l2: " + JSON.stringify(l2));
	if (pointsEqual(l1[0], l2[0])) {
		l2 = [l1[0], l2[1], l2[2]];
	} else if (pointsEqual(l1[1], l2[0])) {
		l2 = [l1[1], l2[1], l2[2]];
	}
	if (pointsEqual(l1[0], l2[1])) {
		l2 = [l2[0], l1[0], l2[2]];
	} else if (pointsEqual(l1[1], l2[1])) {
		l2 = [l2[0], l1[1], l2[2]];
	}

	// Check if lines are parallel/collinear
	const areParallel =
		areCollinear(l1[0], l1[1], l2[0]) && areCollinear(l1[0], l1[1], l2[1]);

	if (areParallel) {
		// Lines are parallel/collinear - handle overlap cases

		// Check if they're on the same line
		if (!areCollinear(l1[0], l1[1], l2[0])) {
			return [[l1], [l2]]; // Parallel but not collinear - not bothering each other
		}

		// Check direction: if opposite, they should cancel (or partially cancel)
		const l1Dir = { x: l1[1].x - l1[0].x, y: l1[1].y - l1[0].y };
		const l2Dir = { x: l2[1].x - l2[0].x, y: l2[1].y - l2[0].y };
		const dotProduct = l1Dir.x * l2Dir.x + l1Dir.y * l2Dir.y;
		const sameDirection = dotProduct > 0;

		// Collect all unique points on the line
		const points = [l1[0], l1[1], l2[0], l2[1]];

		// Sort points along the line direction
		const sortKey = Math.abs(l1Dir.x) > Math.abs(l1Dir.y) ? "x" : "y";
		const sortedPoints = points.sort((a, b) => a[sortKey] - b[sortKey]);

		// Remove duplicates
		const uniquePoints: Point[] = [];
		for (const point of sortedPoints) {
			if (
				uniquePoints.length === 0 ||
				!pointsEqual(point, uniquePoints[uniquePoints.length - 1])
			) {
				uniquePoints.push(point);
			}
		}

		if (uniquePoints.length < 2) {
			// Lines are identical
			if (sameDirection) {
				return [[[l1[0], l1[1], l1[2] + l2[2]]], []];
			} else {
				const netCount = l1[2] - l2[2];
				if (netCount === 0) return [[], []];
				if (netCount > 0) return [[[l1[0], l1[1], netCount]], []];
				return [[[l2[0], l2[1], -netCount]], []];
			}
		}

		// Build segments with counts
		const l1Lines: LineWithCount[] = [];
		const l2Lines: LineWithCount[] = [];

		// Determine if the sorted direction matches the original l1 direction
		const sortedDir = {
			x: uniquePoints[uniquePoints.length - 1].x - uniquePoints[0].x,
			y: uniquePoints[uniquePoints.length - 1].y - uniquePoints[0].y,
		};
		const l1DotSorted = l1Dir.x * sortedDir.x + l1Dir.y * sortedDir.y;
		const l1ReversedFromSorted = l1DotSorted < 0;

		for (let i = 0; i < uniquePoints.length - 1; i++) {
			const segStart = uniquePoints[i];
			const segEnd = uniquePoints[i + 1];

			// Check which lines cover this segment
			const l1Covers =
				isPointOnSegment(segStart, l1[0], l1[1]) &&
				isPointOnSegment(segEnd, l1[0], l1[1]);
			const l2Covers =
				isPointOnSegment(segStart, l2[0], l2[1]) &&
				isPointOnSegment(segEnd, l2[0], l2[1]);

			// Skip segments that aren't covered by either line (gaps between non-overlapping segments)
			if (!l1Covers && !l2Covers) {
				continue;
			}

			let count = 0;
			if (l1Covers) {
				// If l1's direction is reversed from sorted, negate the count
				count += l1ReversedFromSorted ? -l1[2] : l1[2];
			}
			if (l2Covers) {
				if (sameDirection) {
					// Same direction means l2 has the same reversal as l1
					count += l1ReversedFromSorted ? -l2[2] : l2[2];
				} else {
					// Opposite direction means l2 has opposite reversal to l1
					count -= l1ReversedFromSorted ? -l2[2] : l2[2];
				}
			}

			if (count >= 0) {
				if (l1Covers) {
					l1Lines.push([segStart, segEnd, count]);
				} else {
					l2Lines.push([segStart, segEnd, count]);
				}
			} else {
				if (l1Covers) {
					l1Lines.push([segEnd, segStart, -count]);
				} else {
					l2Lines.push([segEnd, segStart, -count]);
				}
			}
		}

		return [l1Lines, l2Lines];
	}

	// Lines are not parallel - check for crossing intersection or endpoint on line
	let intersection = linesIntersect(l1[0], l1[1], l2[0], l2[1]);

	// If no intersection found, check if any endpoint of one line is on the other line
	if (!intersection) {
		// Check if l2's endpoints are on l1
		if (isPointOnSegment(l2[0], l1[0], l1[1])) {
			intersection = l2[0];
		} else if (isPointOnSegment(l2[1], l1[0], l1[1])) {
			intersection = l2[1];
		}
		// Check if l1's endpoints are on l2
		else if (isPointOnSegment(l1[0], l2[0], l2[1])) {
			intersection = l1[0];
		} else if (isPointOnSegment(l1[1], l2[0], l2[1])) {
			intersection = l1[1];
		}
	}

	if (!intersection) {
		return [[l1], [l2]]; // No intersection - not bothering each other
	}

	// Check if intersection is at endpoints for each line
	const l1AtStart = pointsEqual(intersection, l1[0]);
	const l1AtEnd = pointsEqual(intersection, l1[1]);
	const l2AtStart = pointsEqual(intersection, l2[0]);
	const l2AtEnd = pointsEqual(intersection, l2[1]);

	// Only skip if both lines have the intersection at their endpoints (corner touching)
	// AND neither line needs to be split
	if ((l1AtStart || l1AtEnd) && (l2AtStart || l2AtEnd)) {
		return [[l1], [l2]]; // Just touching at corners, not bothering each other
	}

	const l1Lines: LineWithCount[] = [];
	const l2Lines: LineWithCount[] = [];

	// Split l1 if intersection is not at endpoints
	if (!l1AtStart && !l1AtEnd) {
		l1Lines.push([l1[0], intersection, l1[2]]);
		l1Lines.push([intersection, l1[1], l1[2]]);
	} else {
		l1Lines.push(l1);
	}

	// Split l2 if intersection is not at endpoints
	if (!l2AtStart && !l2AtEnd) {
		l2Lines.push([l2[0], intersection, l2[2]]);
		l2Lines.push([intersection, l2[1], l2[2]]);
	} else {
		l2Lines.push(l2);
	}

	return [l1Lines, l2Lines];
}

export const _test = import.meta.env.PROD
	? {}
	: {
		linesSplitAtIntersect,
	};