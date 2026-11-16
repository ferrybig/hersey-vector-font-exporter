import { describe, expect, test } from "vitest";
import { _test } from "./line";
import type { Point } from "./point";

const { linesSplitAtIntersect } = _test as Required<typeof _test>;

type LineWithCount = [start: Point, end: Point, occurrences: number];

// Helper to create a set key for a line (order-independent comparison)
function lineToSetKey(line: LineWithCount): string {
	const [p1, p2, count] = line;
	// Create a normalized key that doesn't depend on direction
	return `${p1.x},${p1.y}-${p2.x},${p2.y}:${count}`;
}

function lineSetsEqual(
	actual: LineWithCount[],
	expected: LineWithCount[],
): boolean {
	if (actual.length !== expected.length) return false;

	const actualSet = new Set(actual.map(lineToSetKey));
	const expectedSet = new Set(expected.map(lineToSetKey));

	if (actualSet.size !== expectedSet.size) return false;

	for (const key of actualSet) {
		if (!expectedSet.has(key)) return false;
	}

	return true;
}

describe("linesSplitAtIntersect", () => {
	test("crossing lines", () => {
		const line1: LineWithCount = [{ x: 5, y: 0 }, { x: 5, y: 10 }, 1];
		const line2: LineWithCount = [{ x: 0, y: 5 }, { x: 10, y: 5 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 5, y: 0 }, { x: 5, y: 5 }, 1],
			[{ x: 5, y: 5 }, { x: 5, y: 10 }, 1],
			[{ x: 0, y: 5 }, { x: 5, y: 5 }, 1],
			[{ x: 5, y: 5 }, { x: 10, y: 5 }, 1],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
		// l1 should be split into 2 parts
		expect(l1Lines.length).toBe(2);
		// l2 should be split into 2 parts
		expect(l2Lines.length).toBe(2);
	});

	test("overlapping parallel lines", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 1, y: 0 }, { x: 9, y: 0 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 0, y: 0 }, { x: 1, y: 0 }, 1],
			[{ x: 1, y: 0 }, { x: 9, y: 0 }, 2],
			[{ x: 9, y: 0 }, { x: 10, y: 0 }, 1],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("fully overlapping parallel lines", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 2]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("fully overlapping parallel lines in the other direction", () => {
		const line1: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 10, y: 0 }, { x: 0, y: 0 }, 2]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("Lines in the same plane, but not touching", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 1, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 2, y: 0 }, { x: 3, y: 0 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);

		expect(l1Lines).toSatisfy((res) =>
			lineSetsEqual(res, [[{ x: 0, y: 0 }, { x: 1, y: 0 }, 1]]),
		);
		expect(l2Lines).toSatisfy((res) =>
			lineSetsEqual(res, [[{ x: 2, y: 0 }, { x: 3, y: 0 }, 1]]),
		);
	});

	test("lines going in 2 directions should cancel each other", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		// Lines cancel each other but count 0 is kept
		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 0]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("lines going in 2 directions should count properly", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 2];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 10, y: 0 }, { x: 0, y: 0 }, 1]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("lines hitting another on the start point", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 5, y: 0 }, { x: 0, y: 10 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 0, y: 0 }, { x: 5, y: 0 }, 1],
			[{ x: 5, y: 0 }, { x: 10, y: 0 }, 1],
			[{ x: 5, y: 0 }, { x: 0, y: 10 }, 1],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
		// l1 should be split
		expect(l1Lines.length).toBe(2);
		// l2 should not be split
		expect(l2Lines.length).toBe(1);
	});

	test("lines not bothering each other should return input back", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 5, y: 1 }, { x: 0, y: 10 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 0, y: 0 }, { x: 10, y: 0 }, 1],
			[{ x: 5, y: 1 }, { x: 0, y: 10 }, 1],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
		// Both should be unchanged
		expect(l1Lines.length).toBe(1);
		expect(l2Lines.length).toBe(1);
	});

	test("lines touching each other on a corner are not bothering each other", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 1];
		const line2: LineWithCount = [{ x: 0, y: 0 }, { x: 0, y: 10 }, 1];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 0, y: 0 }, { x: 10, y: 0 }, 1],
			[{ x: 0, y: 0 }, { x: 0, y: 10 }, 1],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
		// Both should be unchanged
		expect(l1Lines.length).toBe(1);
		expect(l2Lines.length).toBe(1);
	});

	test("overlapping parallel lines with higher counts", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 3];
		const line2: LineWithCount = [{ x: 1, y: 0 }, { x: 9, y: 0 }, 2];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 0, y: 0 }, { x: 1, y: 0 }, 3],
			[{ x: 1, y: 0 }, { x: 9, y: 0 }, 5],
			[{ x: 9, y: 0 }, { x: 10, y: 0 }, 3],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("fully overlapping parallel lines with higher counts", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 3];
		const line2: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 5];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 8]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("lines in opposite directions with higher counts cancel partially", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 3];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 2];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 1]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("lines in opposite directions with higher counts cancel completely", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 5];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 5];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		// Lines cancel completely but count 0 is kept
		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 0]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("lines in opposite directions where l2 count exceeds l1", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 2];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, 5];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 10, y: 0 }, { x: 0, y: 0 }, 3]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("partially overlapping lines with higher counts", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 4];
		const line2: LineWithCount = [{ x: 5, y: 0 }, { x: 15, y: 0 }, 3];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [
			[{ x: 0, y: 0 }, { x: 5, y: 0 }, 4],
			[{ x: 5, y: 0 }, { x: 10, y: 0 }, 7],
			[{ x: 10, y: 0 }, { x: 15, y: 0 }, 3],
		];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("negative occurrence count with same direction adds (double inversion)", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, -3];
		const line2: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, -2];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		// When both are negative in same direction, they add to -5
		// Since the result is negative, line is reversed with positive count
		const expected: LineWithCount[] = [[{ x: 10, y: 0 }, { x: 0, y: 0 }, 5]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("positive and negative counts in same direction cancel", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 5];
		const line2: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, -3];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 2]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});

	test("negative count with opposite direction creates positive result", () => {
		const line1: LineWithCount = [{ x: 0, y: 0 }, { x: 10, y: 0 }, 3];
		const line2: LineWithCount = [{ x: 10, y: 0 }, { x: 0, y: 0 }, -2];

		const [l1Lines, l2Lines] = linesSplitAtIntersect(line1, line2);
		const result = [...l1Lines, ...l2Lines];

		// l1 count: 3, l2 count inverted: -(-2) = +2, total = 5
		const expected: LineWithCount[] = [[{ x: 0, y: 0 }, { x: 10, y: 0 }, 5]];

		expect(lineSetsEqual(result, expected)).toBe(true);
	});
});
