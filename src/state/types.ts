export interface Glyph {
	character: string;
	value: string;
}
export interface State {
	/** The font family name, used for the page heading and the exported font. */
	fontName: string;
	glyphsList: number[];
	glyphsById: Record<number, Glyph>;
	/** The weight as a CSS / OpenType weight class: 400 is Regular, 700 Bold. */
	fontWeight: number;
	advancedEditorMode: boolean;
	maximizedGlyphId: number | null;
	examples: string[];
}

export function initialState(): State {
	return {
		fontName: 'Hershey',
		glyphsList: [],
		glyphsById: {},
		fontWeight: 400,
		advancedEditorMode: false,
		maximizedGlyphId: null,
		examples: [],
	};
}
