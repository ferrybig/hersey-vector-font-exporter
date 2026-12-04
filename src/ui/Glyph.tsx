import { useDeferredValue, useLayoutEffect, useRef } from 'react';
import { useIsInViewport } from '../hooks/useIsInViewport';
import {
	useAdvancedEditorMode,
	useRemoveGlyph as useDeleteGlyphById,
	useGlyphById,
	useRenderThickness,
	useMaximizeGlyph as useSetMaximizedGlyphId,
	useUpdateGlyphCharacter,
	useUpdateGlyphValue,
} from '../state';
import { displayCharacter } from '../vector-font/characters';
import {
	useParsedPathToPenSvgPath,
	useParsedPathToSvgPath,
	useParsePath,
} from '../vector-font/parser';
import { penColor } from './colors';
import classes from './Glyph.module.scss';

export interface Glyph {
	itemId: number;
}
export function Glyph({ itemId }: Glyph) {
	const svgRef = useRef<SVGSVGElement>(null);
	const isInViewport = useIsInViewport(svgRef);

	const { character, value } = useGlyphById(itemId);
	const updateGlyphCharacter = useUpdateGlyphCharacter();
	const updateGlyphValue = useUpdateGlyphValue();
	const renderThicknessRaw = useDeferredValue(useRenderThickness());

	const parsedRaw = useParsePath(value);
	const parsed = useDeferredValue(parsedRaw);
	const renderThickness = useDeferredValue(renderThicknessRaw);
	const isLoading =
		isInViewport && (parsedRaw !== parsed || renderThicknessRaw !== renderThickness);

	//const hersheyMoveCommands = useParsedPathToSvgPath(parsed.nodes, true);
	const hersheyLineCommands = useParsedPathToSvgPath(parsed.nodes, false);
	const penPath = useParsedPathToPenSvgPath(parsed.nodes, renderThickness);

	const valueRef = useRef<HTMLTextAreaElement>(null);
	useLayoutEffect(() => {
		valueRef.current?.setCustomValidity(parsed.error ? parsed.error.message : '');
	}, [parsed.error]);
	const deleteGlyph = useDeleteGlyphById();
	const maximizedGlyphId = useSetMaximizedGlyphId();

	const errorToShow = parsed.error;
	const advancedEditorMode = useAdvancedEditorMode();
	return (
		<div className={classes.root}>
			<div className={isLoading ? classes.svgContainerLoading : classes.svgContainer}>
				<svg
					className={classes.svg}
					viewBox="-20 -20 40 40"
					role="presentation"
					ref={svgRef}
				>
					<g>
						<path d={penPath} fillRule="nonzero" stroke="none" fill="currentColor" />
						{advancedEditorMode && (
							<>
								<path
									d={hersheyLineCommands}
									stroke={'white'}
									fill="none"
									strokeWidth={0.2}
									strokeLinecap="round"
									strokeLinejoin="round"
								/>
								<path
									d={hersheyLineCommands}
									stroke={penColor}
									fill="none"
									strokeWidth={0.2}
								/>
							</>
						)}
					</g>
				</svg>
				<button
					type="button"
					className={classes.buttonDelete}
					onClick={() => deleteGlyph(itemId)}
					title="Delete Glyph"
				>
					&times;
				</button>
				<button
					type="button"
					className={classes.buttonMaximize}
					onClick={() => maximizedGlyphId(itemId)}
					title="Maximize Glyph View"
				>
					&#x26F6;
				</button>
			</div>
			{errorToShow && (
				<p className={classes.error} title={errorToShow.message}>
					⚠ {errorToShow.message}
				</p>
			)}
			<input
				aria-label="Character"
				title="The character this glyph is used for: type it, or a code point such as U+E000"
				name="character"
				spellCheck="false"
				type="text"
				value={displayCharacter(character)}
				onChange={(e) => updateGlyphCharacter(itemId, e.target.value)}
			/>
			{/* Always rendered: entry-client.tsx reads the glyph code back from it on hydration. */}
			<textarea
				ref={valueRef}
				name="path"
				aria-label="Hershey glyph code"
				spellCheck="false"
				hidden={!advancedEditorMode}
				value={value}
				onChange={(e) => updateGlyphValue(itemId, e.target.value)}
			/>
		</div>
	);
}
