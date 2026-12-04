import type { Glyph } from '../state/types';
import { familyNameFromFile } from './jhf';

/**
 * Reads the glyphs from a rendered font page: each glyph has a character input and a path
 * textarea, in order. The client reads its own page this way when it starts.
 */
export function glyphsFromDocument(root: ParentNode): Glyph[] {
	const characters = root.querySelectorAll<HTMLInputElement>('[name=character]');
	const paths = root.querySelectorAll<HTMLTextAreaElement>('[name=path]');
	const glyphs: Glyph[] = [];
	for (let i = 0; i < Math.min(characters.length, paths.length); i++) {
		glyphs.push({ character: characters[i].value, value: paths[i].value });
	}
	return glyphs;
}

export interface BundledFont {
	familyName: string;
	glyphs: Glyph[];
}

const loaded = new Map<string, Promise<BundledFont>>();

/** Loads a bundled Hershey font from its page, such as font-greek.html; each page loads once. */
export function fetchBundledFont(page: string): Promise<BundledFont> {
	let font = loaded.get(page);
	if (!font) {
		font = (async () => {
			const response = await fetch(page);
			if (!response.ok) throw new Error(`Could not load ${page}: ${response.status}`);
			const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
			return { familyName: familyNameFromFile(page), glyphs: glyphsFromDocument(doc) };
		})();
		// A failed load may be retried.
		font.catch(() => loaded.delete(page));
		loaded.set(page, font);
	}
	return font;
}
