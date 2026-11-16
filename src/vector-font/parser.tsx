import { useEffect, useMemo } from 'react';
import { type Outline, type Point, unionOutlines } from '../outline';
import { strokeToOutline } from '../outline/stroke';

export interface ParsedPath {
	id: string;
	nodes: ParsedPathNode[];
	error: Error | null;
	x: number;
	y: number;
}
export interface ParsedPathNode {
	x: number;
	y: number;
	stroke: boolean;
}
const R_ASCII = 'R'.charCodeAt(0);
const SPACE_ASCII = ' '.charCodeAt(0);
export function parsePath(path: string): ParsedPath {
	try {
		// Remove line breaks from hard-wrapped text
		const cleanPath = path.replace(/\n/g, '');

		if (cleanPath.length < 10) {
			throw new Error('Path too short');
		}
		const id = cleanPath.substring(0, 5);

		let vertexCount = parseInt(cleanPath.substring(5, 8).trim(), 10) - 1;
		if (Number.isNaN(vertexCount) || vertexCount < 0) {
			throw new Error('Invalid vertex count');
		}

		const x = cleanPath.charCodeAt(8) - R_ASCII;
		const y = cleanPath.charCodeAt(9) - R_ASCII;

		// Start of vertex data
		let error = null;
		if (cleanPath.length - 10 !== vertexCount * 2) {
			error = new Error(
				`Expected ${vertexCount * 2} vertex characters, got ${cleanPath.length - 10}`,
			);
			vertexCount = Math.min(vertexCount, Math.floor((cleanPath.length - 10) / 2));
		}

		const nodes: ParsedPathNode[] = [];
		let stroke = false;

		for (let i = 0; i < vertexCount; i++) {
			const xChar = cleanPath.charCodeAt(10 + i * 2);
			const yChar = cleanPath.charCodeAt(10 + i * 2 + 1);
			if (!xChar || !yChar) {
				throw new Error(`Missing coordinate at vertex ${i}`);
			}
			if (xChar === SPACE_ASCII && yChar === R_ASCII) {
				stroke = false;
				continue;
			}
			const x = xChar - R_ASCII;
			const y = yChar - R_ASCII;
			nodes.push({ x, y, stroke });
			stroke = true;
		}
		return { id, nodes, error, x, y };
	} catch (e) {
		return {
			id: '     ',
			nodes: [],
			error: new Error(`Parse error: ${e instanceof Error ? e.message : String(e)}`),
			x: 0,
			y: 0,
		};
	}
}

export function useParsePath(path: string): ParsedPath {
	return useMemo((): ParsedPath => {
		return parsePath(path);
	}, [path]);
}
export function useParsedPathToSvgPath(
	path: ParsedPathNode[],
	everythingIsAStroke: boolean,
): string {
	return useMemo(() => {
		let svg = '';
		let pendingMove = '';
		for (let i = 0; i < path.length; i++) {
			const node = path[i];
			const coordinates = `${Number(node.x)} ${Number(node.y)}`;
			if ((node.stroke || everythingIsAStroke) && i !== 0) {
				svg += `${pendingMove}L${coordinates}`;
				pendingMove = '';
			} else {
				pendingMove = `M${coordinates}`;
			}
		}
		return svg;
	}, [path, everythingIsAStroke]);
}
export function useParsedPathToOutline(path: ParsedPathNode[], thickness: number): {outline: Outline[], outlineError: Error | null} {
	return useMemo(() => {
		// Simple outline generation by offsetting points perpendicular to the path direction
		try {
			const outlines: Outline[] = [];
			const stroke: Point[] = [];
			for (let i = 0; i < path.length; i++) {
				if (!path[i].stroke) {
					if (stroke.length > 1) {
						outlines.push(
							...strokeToOutline(stroke, {
								strokeWidth: thickness,
								lineCap: 'round',
								lineJoin: 'round',
							}),
						);
					}
					stroke.length = 0;
				}
				stroke.push({ x: path[i].x, y: path[i].y });
			}
			if (stroke.length > 1) {
				outlines.push(
					...strokeToOutline(stroke, {
						strokeWidth: thickness,
						lineCap: 'round',
						lineJoin: 'round',
					}),
				);
			}
			return { outline: unionOutlines(outlines), outlineError: null };
		} catch (e) {
			console.error('Error generating outline:', e);
			return { outline: [], outlineError: e instanceof Error ? e : new Error(String(e)) };
		}
	}, [path, thickness]);
}
