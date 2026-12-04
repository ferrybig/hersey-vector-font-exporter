export interface Glyph {
	character: string;
	value: string;
}
export interface State {
	glyphsList: number[];
	glyphsById: Record<number, Glyph>;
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
