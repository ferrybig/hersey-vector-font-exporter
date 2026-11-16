// Shared state types - can be imported by both client and server code
export interface State {
	glyphsList: number[];
	glyphsById: Record<number, { character: string; value: string }>;
	renderThickness: number;
	advancedEditorMode: boolean;
	maximizedGlyphId: number | null;
	examples: string[];
}

export function initialState(): State {
	return {
		glyphsList: [],
		glyphsById: {},
		renderThickness: 1,
		advancedEditorMode: false,
		maximizedGlyphId: null,
		examples: [],
	};
}
