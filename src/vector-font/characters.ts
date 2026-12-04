/**
 * Glyphs are mapped to a character by a string. Most fields hold the character itself, but
 * characters an ordinary font cannot show, such as those in the Private Use Area, are easier to
 * read and type as a code point: "U+E001".
 */

const CODE_POINT = /^U\+([0-9A-F]{4,6})$/i;

/** The code point a character field maps its glyph to, or undefined when it maps to nothing. */
export function characterCodePoint(character: string): number | undefined {
	const match = CODE_POINT.exec(character.trim());
	if (match) {
		const codePoint = parseInt(match[1], 16);
		return codePoint <= 0x10ffff ? codePoint : undefined;
	}
	return character.codePointAt(0);
}

/** Whether a code point is in one of the Private Use Areas, where no standard character lives. */
export function isPrivateUse(codePoint: number): boolean {
	return (
		(codePoint >= 0xe000 && codePoint <= 0xf8ff) ||
		(codePoint >= 0xf0000 && codePoint <= 0xffffd) ||
		(codePoint >= 0x100000 && codePoint <= 0x10fffd)
	);
}

export function formatCodePoint(codePoint: number): string {
	return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** How to show a stored character in its field: a Private Use character as "U+E001". */
export function displayCharacter(character: string): string {
	const codePoint = character.codePointAt(0);
	if (codePoint !== undefined && [...character].length === 1 && isPrivateUse(codePoint)) {
		return formatCodePoint(codePoint);
	}
	return character;
}
