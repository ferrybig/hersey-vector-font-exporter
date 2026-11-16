import { EPSILON } from "./math";

export interface Point {
	x: number;
	y: number;
}

export function pointsEqual(p1: Point, p2: Point): boolean {
	return Math.abs(p1.x - p2.x) < EPSILON && Math.abs(p1.y - p2.y) < EPSILON;
}

// Helper to check if three points are collinear
export function areCollinear(p1: Point, p2: Point, p3: Point): boolean {
	const crossProduct = (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
	return Math.abs(crossProduct) < EPSILON;
}
