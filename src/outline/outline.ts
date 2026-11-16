import {
	type Line,
	type LineWithCount,
	type LineWithCountAndStart,
	linesSplitAtIntersect,
} from "./line";
import { EPSILON } from "./math";
import { areCollinear, type Point, pointsEqual } from "./point";

export type Outline = Point[];

function unionOutlinesSplitCount(outlines: Outline[]): LineWithCountAndStart[] {
	// Spread everything into line segments for processing
	const linesInput: LineWithCountAndStart[] = [];
	for (const outline of outlines) {
		for (let i = 0; i < outline.length; i++) {
			const newInput: LineWithCount = [
				outline[i],
				outline[(i + 1) % outline.length],
				1,
			];
			linesInput.push([newInput, 0]);
		}
	}
	return linesInput;
}
function unionOutlinesMergeLines(
	linesInput: LineWithCountAndStart[]
): LineWithCount[] {
	const out: LineWithCount[] = [];
	mainLoop: for (let i = 0; i < linesInput.length; i++) {
		let [input, searchStartIndex] = linesInput[i];
		const linesLength = out.length;
		for (let j = searchStartIndex; j < linesLength; j++) {
			const [existing, newLines] = linesSplitAtIntersect(out[j], input);
			// console.log({
			// 	aIndex: i,
			// 	bIndex: j,
			// 	a: out[j],
			// 	b: input,
			// 	newA: existing,
			// 	newB: newLines,
			// });
			if (existing.length === 0) {
				throw new Error(
					`Unexpected zero-length existing lines when combining lines in unionOutlines: ${JSON.stringify(
						out[j]
					)} with ${JSON.stringify(input)}`
				);
			}
			out[j] = existing[0];
			for (let k = 1; k < existing.length; k++) {
				out.push(existing[k]);
			}
			if (newLines.length === 0) {
				// The input line was fully consumed
				continue mainLoop;
			}
			linesInput[i][0] = input = newLines[0];
			// Add any new lines to the input list for further processing
			for (let k = 1; k < newLines.length; k++) {
				linesInput.push([newLines[k], j + 1]);
			}
		}
		out.push(linesInput[i][0]);
	}
	return out;
}
function unionOutlinesCollapseCloseByPoints(
	lines: LineWithCount[]
): LineWithCount[] {
	const seenPoints: Point[] = [];
	const out: LineWithCount[] = [];
	for (const line of lines) {
		if (pointsEqual(line[0], line[1])) {
			// Degenerate line, skip
			continue;
		}
		let p1: Point | null = null;
		let p2: Point | null = null;
		for (let i = 0; i < seenPoints.length; i++) {
			if (p1 == null && pointsEqual(seenPoints[i], line[0])) {
				p1 = seenPoints[i];
				if (p2 != null) break;
			}
			if (p2 == null && pointsEqual(seenPoints[i], line[1])) {
				p2 = seenPoints[i];
				if (p1 != null) break;
			}
		}
		if (!p1) {
			seenPoints.push(line[0]);
			p1 = line[0];
		}
		if (!p2) {
			seenPoints.push(line[1]);
			p2 = line[1];
		}
		if (p1 === p2) {
			// Degenerate line after collapsing points, skip
			continue;
		}
		out.push([p1, p2, line[2]]);
	}
	return out;
}
function unionOutlinesNormalizeLines(lines: LineWithCount[]): Point[] {
	const out: Point[] = [];
	for (const line of lines) {
		const x = line[0].x - line[1].x;
		const y = line[0].y - line[1].y;
		const total = x * x + y * y;
		if (total === 0) {
			throw new Error(
				`Invalid line with zero length: ${JSON.stringify(line)}`
			);
		}
		const length = Math.sqrt(total);
		out.push({ x: x / length, y: y / length });
	}
	return out;
}
export function unionOutlinesSweepLinesVertical(
	linesInput: LineWithCount[],
	normalizedLines: Point[],
	skipAngled: boolean = false,
	skipStraight: boolean = false
): Line[] {
	const out: Line[] = [];
	const yCoordinatesToVisit = new Set<number>();
	for (const line of linesInput) {
		yCoordinatesToVisit.add(line[0].y);
		yCoordinatesToVisit.add(line[1].y);
	}
	const sortedYCoordinatesToVisit = Array.from(yCoordinatesToVisit).sort(
		(a, b) => a - b
	);
	for (const y of sortedYCoordinatesToVisit) {
		// Find all lines that cross this Y coordinate
		const crossingLines: [
			p1: Point,
			p2: Point,
			count: number,
			include: boolean,
			crossingX: number,
			otherPointX: number
		][] = [];
		for (let i = 0; i < linesInput.length; i++) {
			const line = linesInput[i];
			const normal = normalizedLines[i];
			if (line[0].y === y && line[1].y > y) {
				crossingLines.push([
					line[0],
					line[1],
					-line[2],
					true,
					line[0].x,
					-normal.x,
				]);
			} else if (line[1].y === y && line[0].y > y) {
				crossingLines.push([
					line[1],
					line[0],
					line[2],
					true,
					line[1].x,
					normal.x,
				]);
			} else if (line[0].y < y && line[1].y > y) {
				// Line crosses the Y coordinate somewhere in between
				const slope = (line[1].x - line[0].x) / (line[1].y - line[0].y);
				const crossingX = line[0].x + slope * (y - line[0].y);
				//const otherPointX = line[0].y < line[1].y ? line[1].x : line[0].x;
				crossingLines.push([
					line[0],
					line[1],
					-line[2],
					false,
					crossingX,
					0, // Don't care about otherPointY here, there should be exactly one line crossing this plane
				]);
			} else if (line[1].y < y && line[0].y > y) {
				// Line crosses the Y coordinate somewhere in between
				const slope = (line[1].x - line[0].x) / (line[1].y - line[0].y);
				const crossingX = line[0].x + slope * (y - line[0].y);
				//const otherPointX = line[0].y < line[1].y ? line[1].x : line[0].x;
				crossingLines.push([
					line[1],
					line[0],
					line[2],
					false,
					crossingX,
					0, // Don't care about otherPointY here, there should be exactly one line crossing this plane
				]);
			}
		}
		// Sort crossing lines by their X coordinate at this Y, then by other point Y to stabilize order
		crossingLines.sort((a, b) => {
			if (a[4] !== b[4]) return a[4] - b[4];
			if (a[5] !== b[5]) return a[5] - b[5];
			if (a[2] !== b[2]) return b[2] - a[2];
			return 0;
		});
		//console.log("crossingLinesY", y, crossingLines);
		// We want to output lines than cross the boundary between count 0 and count != 0
		let inside = false;
		let currentCount = 0;
		for (let i = 0; i < crossingLines.length; i++) {
			const line = crossingLines[i];
			currentCount += line[2];
			if (currentCount < 0) {
				throw new Error(
					`Unexpected negative count (${currentCount}) when processing crossing lines at Y=${y} in unionOutlinesSweepLinesVertical, is the input shape manifold? ${JSON.stringify(crossingLines)}`,
				);
			}
			const newInside = currentCount > 0;
			if (inside !== newInside) {
				inside = newInside;
				if (!line[3]) continue; // Only care about lines that actually cross at this Y
				if (skipStraight && line[0].x === line[1].x) continue;
				if (skipAngled && line[0].x !== line[1].x) continue;
				// State changed - output a line segment
				// The next weird logic makes sure the line goes counter clockwise // TODO verify if it is actually counter clockwise
				// Note that the logic is inverted compared to the horizontal sweep
				if (inside === line[0].y > line[1].y) {
					out.push([line[0], line[1]]);
					//console.log('adding line', [line[0], line[1]]);
				} else {
					out.push([line[1], line[0]]);
					//console.log('adding line', [line[1], line[0]]);
				}
			}
		}
		if (currentCount !== 0) {
			throw new Error(
				`Unexpected non-zero count (${currentCount}) after processing all crossing lines at Y=${y} in unionOutlinesSweepLinesVertical, is the input shape manifold? ${JSON.stringify(
					crossingLines
				)}`
			);
		}
	}
	return out;
}
function unionOutlinesSweepLinesHorizontal(
	linesInput: LineWithCount[],
	normalizedLines: Point[],
	skipAngled: boolean = false,
	skipStraight: boolean = false
): Line[] {
	const out: Line[] = [];
	const xCoordinatesToVisit = new Set<number>();
	for (const line of linesInput) {
		xCoordinatesToVisit.add(line[0].x);
		xCoordinatesToVisit.add(line[1].x);
	}
	const sortedXCoordinatesToVisit = Array.from(xCoordinatesToVisit).sort(
		(a, b) => a - b
	);
	for (const x of sortedXCoordinatesToVisit) {
		// Find all lines that cross this X coordinate
		const crossingLines: [
			p1: Point,
			p2: Point,
			count: number,
			include: boolean,
			crossingY: number,
			otherPointY: number
		][] = [];
		for (let i = 0; i < linesInput.length; i++) {
			const line = linesInput[i];
			const normal = normalizedLines[i];
			if (line[0].x === x && line[1].x > x) {
				crossingLines.push([
					line[0],
					line[1],
					line[2],
					true,
					line[0].y,
					-normal.y,
				]);
			} else if (line[1].x === x && line[0].x > x) {
				crossingLines.push([
					line[1],
					line[0],
					-line[2],
					true,
					line[1].y,
					normal.y,
				]);
			} else if (line[0].x < x && line[1].x > x) {
				// Line crosses the X coordinate somewhere in between
				const slope = (line[1].y - line[0].y) / (line[1].x - line[0].x);
				const crossingY = line[0].y + slope * (x - line[0].x);
				//const otherPointY = line[0].x < line[1].x ? line[1].y : line[0].y;
				crossingLines.push([
					line[0],
					line[1],
					line[2],
					false,
					crossingY,
					0, // Don't care about otherPointY here, there should be exactly one line crossing this plane
				]);
			} else if (line[1].x < x && line[0].x > x) {
				// Line crosses the X coordinate somewhere in between
				const slope = (line[1].y - line[0].y) / (line[1].x - line[0].x);
				const crossingY = line[0].y + slope * (x - line[0].x);
				//const otherPointY = line[0].x < line[1].x ? line[1].y : line[0].y;
				crossingLines.push([
					line[1],
					line[0],
					-line[2],
					false,
					crossingY,
					0, // Don't care about otherPointY here, there should be exactly one line crossing this plane
				]);
			}
		}
		// Sort crossing lines by their Y coordinate at this X, then by other point X to stabilize order
		crossingLines.sort((a, b) => {
			if (a[4] !== b[4]) return a[4] - b[4];
			if (a[5] !== b[5]) return a[5] - b[5];
			if (a[2] !== b[2]) return b[2] - a[2];
			//throw new Error(`Unexpected identical crossing lines in unionOutlinesSweepLinesHorizontal at X=${x}: ${JSON.stringify(crossingLines)}`);
			return 0;
		});
		//console.log('crossingLinesX', x, crossingLines);
		// We want to output lines than cross the boundary between count 0 and count != 0
		let inside = false;
		let currentCount = 0;
		for (let i = 0; i < crossingLines.length; i++) {
			const line = crossingLines[i];
			currentCount += line[2];
			if (currentCount < 0) {
				throw new Error(
					`Unexpected negative count (${currentCount}) when processing crossing lines at X=${x} in unionOutlinesSweepLinesHorizontal, is the input shape manifold? ${JSON.stringify(
						crossingLines
					)}`
				);
			}
			const newInside = currentCount > 0;
			if (inside !== newInside) {
				inside = newInside;
				if (!line[3]) continue; // Only care about lines that actually cross at this X
				if (skipStraight && line[0].y === line[1].y) continue;
				if (skipAngled && line[0].y !== line[1].y) continue;
				// State changed - output a line segment
				// The next weird logic makes sure the line goes counter clockwise // TODO verify if it is actually counter clockwise
				// Note that the logic is inverted compared to the vertical sweep
				if (inside !== (line[0].x > line[1].x)) {
					out.push([line[0], line[1]]);
				} else {
					out.push([line[1], line[0]]);
				}
			}
		}
		if (currentCount !== 0) {
			throw new Error(
				`Unexpected non-zero count (${currentCount}) after processing all crossing lines at X=${x} in unionOutlinesSweepLinesHorizontal, is the input shape manifold? ${JSON.stringify(
					crossingLines
				)}`
			);
		}
	}
	return out;
}
function unionOutlinesGroupLinesByPointGroup(
	grouped: [Point, number[]][],
	point: Point
): number {
	let index = 0;
	for (; index < grouped.length; index++) {
		if (
			grouped[index][0].x === point.x &&
			grouped[index][0].y === point.y
		) {
			return index;
		}
	}
	grouped.push([point, []]);
	return index;
}
function unionOutlinesGroupLinesByPoint(input: Line[]): {
	/** The destination point of the line */
	lines: number[];
	/** The list of unique points and their associated line indices */
	points: [
		/** The starting point */
		point: Point,
		/** A pointer to the line list */
		lines: number[]
	][];
} {
	const lines: number[] = [];
	const points: [Point, number[]][] = [];
	for (let index = 0; index < input.length; index++) {
		const startPointIndex = unionOutlinesGroupLinesByPointGroup(
			points,
			input[index][0]
		);
		const endPointIndex = unionOutlinesGroupLinesByPointGroup(
			points,
			input[index][1]
		);
		points[startPointIndex][1].push(index);
		lines.push(endPointIndex);
	}
	return {
		lines,
		points,
	};
}
function unionOutlinesGroupToOutline({
	lines,
	points,
}: ReturnType<typeof unionOutlinesGroupLinesByPoint>): Outline[] {
	const outlines: Outline[] = [];
	const usedLines: boolean[] = [];
	for (let i = 0; i < lines.length; i++) {
		usedLines.push(false);
	}

	for (
		let nextPointToWorkOnIndex = 0;
		nextPointToWorkOnIndex < points.length;
		nextPointToWorkOnIndex++
	) {
		// Does this point have any unvisited lines?
		let nextLineIndex = -1;
		let remainingNewLines = 0;
		for (const lineIndex of points[nextPointToWorkOnIndex][1]) {
			if (!usedLines[lineIndex]) {
				nextLineIndex = lineIndex;
				remainingNewLines++;
			}
		}
		if (nextLineIndex === -1) continue;
		// Start a new outline
		let pendingOutline: number[] | null = null;
		const seenPoints: number[] = [];
		for (let i = 0; i < points.length; i++) {
			seenPoints.push(-1);
		}
		let currentPointIndex = nextPointToWorkOnIndex;
		let insertIndex = 0;
		do {
			const tempOutline: number[] = [];
			do {
				tempOutline.push(currentPointIndex);
				seenPoints[currentPointIndex] = remainingNewLines - 1;
				usedLines[nextLineIndex] = true;
				currentPointIndex = lines[nextLineIndex];
				nextLineIndex = -1;
				remainingNewLines = 0;
				for (const lineIndex of points[currentPointIndex][1]) {
					if (!usedLines[lineIndex]) {
						nextLineIndex = lineIndex;
						remainingNewLines++;
					}
				}
			} while (nextLineIndex !== -1);

			if (!pendingOutline) {
				pendingOutline = tempOutline;
			} else {
				pendingOutline.splice(insertIndex, 0, ...tempOutline);
			}
			// We have finished *an* outline, but we might have missed points with connections in the current shape, find another point to work on
			currentPointIndex = -1;
			for (let i = 0; i < seenPoints.length; i++) {
				// -1: not part of the shape
				// 0: All connections used up
				// >0: we have connected to the point, but didn't use everything up.
				if (seenPoints[i] > 0) {
					currentPointIndex = i;
					break;
				}
			}
			if (currentPointIndex === -1) break;
			insertIndex = -1;
			for (let j = 0; j < pendingOutline.length; j++) {
				if (pendingOutline[j] === currentPointIndex) {
					insertIndex = j;
				}
			}
			if (insertIndex < 0)
				throw new Error(
					`assert failed: ${currentPointIndex} not found in ${pendingOutline}`
				);
			for (const lineIndex of points[currentPointIndex][1]) {
				if (!usedLines[lineIndex]) {
					nextLineIndex = lineIndex;
					remainingNewLines++;
				}
			}
			if (nextLineIndex === -1) throw new Error(`assert failed: nextLineIndex === -1, currentPointIndex = ${currentPointIndex}`);
		} while (currentPointIndex !== -1);
		outlines.push(pendingOutline.map((e) => points[e][0]));
	}
	return outlines;
}
function unionOutlinesRemoveUnnecessaryLines(outlines: Outline[]): Outline[] {
	const newOutlines: Outline[] = [];
	for (const outline of outlines) {
		const newOutline: Outline = [];
		for (let i = 0; i < outline.length; i++) {
			const prevPoint =
				outline[(i - 1 + outline.length) % outline.length];
			const point = outline[i];
			const nextPoint = outline[(i + 1) % outline.length];
			if (areCollinear(prevPoint, point, nextPoint)) {
				// Skip this point
				continue;
			}
			newOutline.push(point);
		}
		if (newOutline.length >= 3) {
			newOutlines.push(newOutline);
		}
	}
	return newOutlines;
}
function unionOutlinesSortFinalOutlines(outlines: Outline[]): Outline[] {
	// Figure out which outlines are contained within each other
	const intersectionCount: number[] = [];
	const lowestXes: number[] = [];
	const lowestYes: number[] = [];
	const indexes: number[] = [];
	const startingPoints: number[] = [];
	for (let i = 0; i < outlines.length; i++) {
		let intersection = 0;
		for (let j = 0; j < outlines.length; j++) {
			if (i === j) continue;
			const polygon = outlines[j];
			const point = outlines[i][0];
			// Ray-casting algorithm to determine if point is in polygon
			let inside = false;
			for (
				let k = 0, l = polygon.length - 1;
				k < polygon.length;
				l = k++
			) {
				const xi = polygon[k].x,
					yi = polygon[k].y;
				const xj = polygon[l].x,
					yj = polygon[l].y;

				const intersect =
					yi > point.y !== yj > point.y &&
					point.x <
						((xj - xi) * (point.y - yi)) / (yj - yi + EPSILON) + xi;
				if (intersect) inside = !inside;
			}
			if (inside) {
				intersection++;
			}
		}
		let lowestX = Infinity;
		let lowestY = Infinity;
		let bestStartingPointIndex = -1;
		for (let j = 0; j < outlines[i].length; j++) {
			const point = outlines[i][j];
			if (point.x < lowestX) lowestX = point.x;
			if (point.y < lowestY) lowestY = point.y;
			if (
				bestStartingPointIndex === -1 ||
				point.x < outlines[i][bestStartingPointIndex].x ||
				(point.x === outlines[i][bestStartingPointIndex].x &&
					point.y < outlines[i][bestStartingPointIndex].y)
			) {
				bestStartingPointIndex = j;
			}
		}
		intersectionCount.push(intersection);
		lowestXes.push(lowestX);
		lowestYes.push(lowestY);
		indexes.push(i);
		startingPoints.push(bestStartingPointIndex);
	}
	indexes.sort((aIndex, bIndex) => {
		const cmp0 = intersectionCount[aIndex] - intersectionCount[bIndex];
		if (cmp0 !== 0) return cmp0;
		const cmp1 = lowestXes[aIndex] - lowestXes[bIndex];
		if (cmp1 !== 0) return cmp1;
		return lowestYes[aIndex] - lowestYes[bIndex];
	});
	const newOutlines: Outline[] = [];
	for (const outlineIndex of indexes) {
		const outline = outlines[outlineIndex];
		const startingPointIndex = startingPoints[outlineIndex];
		const newOutline: Outline = [];
		for (let i = 0; i < outline.length; i++) {
			newOutline.push(outline[(startingPointIndex + i) % outline.length]);
		}
		newOutlines.push(newOutline);
	}
	return newOutlines;
}
/**
 * Combines all outlines together. This uses a sweep line algorithm to find overlapping outlines and merge them.
 * @param input The outlines to combine
 */
export function unionOutlines(input: Outline[]): Outline[] {
	// Spread everything into line segments for processing
	//console.log("input", input);
	const linesInput = unionOutlinesSplitCount(input);
	//console.log("linesInput", linesInput);
	const linesOutput = unionOutlinesMergeLines(linesInput);
	//console.log("linesOutput", linesOutput);
	const collapsed = unionOutlinesCollapseCloseByPoints(linesOutput);
	//console.log("collapsed", collapsed);
	const normals = unionOutlinesNormalizeLines(collapsed);
	const finalLines = [
		...unionOutlinesSweepLinesVertical(collapsed, normals, false, false),
		...unionOutlinesSweepLinesHorizontal(collapsed, normals, true, false),
	];
	// console.log("finalLines", finalLines);
	const grouped = unionOutlinesGroupLinesByPoint(finalLines);
	// console.log("grouped", grouped);
	const outlines = unionOutlinesGroupToOutline(grouped);
	// console.log("outlines", outlines);
	const cleanedOutlines = unionOutlinesRemoveUnnecessaryLines(outlines);
	// console.log("cleanedOutlines", cleanedOutlines);
	const sortedOutlines = unionOutlinesSortFinalOutlines(cleanedOutlines);
	//console.log("sortedOutlines", sortedOutlines);
	return sortedOutlines;
}

export const _test = import.meta.env.PROD
	? {}
	: {
			unionOutlinesCollapseCloseByPoints,
			unionOutlinesNormalizeLines,
			unionOutlinesGroupLinesByPoint,
			unionOutlinesMergeLines,
			unionOutlinesSplitCount,
			unionOutlinesSweepLinesHorizontal,
			unionOutlinesSweepLinesVertical,
			unionOutlinesGroupToOutline,
			unionOutlinesRemoveUnnecessaryLines,
			unionOutlinesSortFinalOutlines,
	  };
