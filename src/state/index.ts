// Client-only state management (uses React hooks)
import { createStore, makeAction, makeReset, makeSelector } from '../store';
import { weightToThickness } from '../vector-font/weight';
import type { Glyph, State } from './types';

// Re-export shared types
export type { State } from './types';
export { initialState } from './types';

const store = createStore<State>('app-state');

export const StoreProvider = store.Provider;

export const useRemoveGlyph = makeAction(store, (state: State, itemId: number) => {
	if (state.glyphsById[itemId]) {
		const glyphsById = { ...state.glyphsById };
		delete glyphsById[itemId];
		return {
			...state,
			glyphsById,
			glyphsList: state.glyphsList.filter((id: number) => id !== itemId),
		};
	}
	return state;
});
export const useUpdateGlyphCharacter = makeAction(
	store,
	(state: State, itemId: number, character: string) => {
		if (state.glyphsById[itemId]) {
			return {
				...state,
				glyphsById: {
					...state.glyphsById,
					[itemId]: {
						...state.glyphsById[itemId],
						character,
					},
				},
			};
		}
		throw new Error(`Glyph not found: ${itemId}`);
	},
);
export const useUpdateGlyphValue = makeAction(
	store,
	(state: State, itemId: number, value: string) => {
		if (state.glyphsById[itemId]) {
			return {
				...state,
				glyphsById: {
					...state.glyphsById,
					[itemId]: {
						...state.glyphsById[itemId],
						value,
					},
				},
			};
		}
		throw new Error(`Glyph not found: ${itemId}`);
	},
);
export const useAddGlyph = makeAction(
	store,
	(state: State, itemId: number, character: string, value: string) => {
		if (!state.glyphsById[itemId]) {
			return {
				...state,
				glyphsById: {
					...state.glyphsById,
					[itemId]: {
						character,
						value,
					},
				},
				glyphsList: [...state.glyphsList, itemId],
			};
		}
		throw new Error(`Glyph already exists: ${itemId}`);
	},
);
export const useAddEmptyGlyph = makeAction(store, (state: State) => {
	const newId = Math.max(-1, ...state.glyphsList) + 1;
	return useAddGlyph.reducer(
		state,
		newId,
		'',
		'12345 22G]KFK[ RKFLFL[K[ RYFXFX[Y[ RYFY[ RLPXP RLQXQ',
	);
});
export const useMaximizeGlyph = makeAction(store, (state: State, itemId: number | null) => {
	return {
		...state,
		maximizedGlyphId: itemId,
	};
});
export const useSetFontWeight = makeAction(store, (state: State, fontWeight: number) => {
	return {
		...state,
		fontWeight,
	};
});
export const useSetAdvancedEditorMode = makeAction(
	store,
	(state: State, advancedEditorMode: boolean) => {
		return {
			...state,
			advancedEditorMode,
		};
	},
);
/** Replaces all glyphs, for example with a font the user opened. */
export const useLoadFont = makeAction(store, (state: State, fontName: string, glyphs: Glyph[]) => {
	const glyphsById: Record<number, Glyph> = {};
	for (let i = 0; i < glyphs.length; i++) glyphsById[i] = glyphs[i];
	return {
		...state,
		fontName,
		glyphsById,
		glyphsList: glyphs.map((_, i) => i),
		maximizedGlyphId: null,
	};
});
export const useReset = makeReset(store);

export const useGlyphList = makeSelector(store, (state: State) => state.glyphsList);
export const useGlyphById = makeSelector(
	store,
	(state: State, itemId: number) => state.glyphsById[itemId],
);
export const useFontName = makeSelector(store, (state: State) => state.fontName);
export const useGlyphsById = makeSelector(store, (state: State) => state.glyphsById);
export const useFontWeight = makeSelector(store, (state: State) => state.fontWeight);
/** The pen thickness in Hershey units for the chosen weight. */
export const useRenderThickness = makeSelector(store, (state: State) =>
	weightToThickness(state.fontWeight),
);
export const useAdvancedEditorMode = makeSelector(
	store,
	(state: State) => state.advancedEditorMode,
);
export const useExamples = makeSelector(store, (state) => state.examples);
