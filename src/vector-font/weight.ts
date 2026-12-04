/** The standard OpenType weight names (usWeightClass), as font designers know them. */
export const WEIGHT_NAMES: Record<number, string> = {
	100: 'Thin',
	200: 'ExtraLight',
	300: 'Light',
	400: 'Regular',
	500: 'Medium',
	600: 'SemiBold',
	700: 'Bold',
	800: 'ExtraBold',
	900: 'Black',
};

export const MIN_WEIGHT = 100;
export const MAX_WEIGHT = 900;
export const DEFAULT_WEIGHT = 400;

/** The name of the nearest standard weight, such as Regular for 400 or 420. */
export function weightName(weight: number): string {
	const nearest = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, Math.round(weight / 100) * 100));
	return WEIGHT_NAMES[nearest];
}

/**
 * The pen thickness, in Hershey units, at each standard weight. Regular (400) is a pen of 1 unit
 * and every 200 weight doubles it, so equal steps on a weight slider look like equal steps in
 * boldness: Thin is 0.35, Bold 2.8 and Black 5.7.
 */
export function standardWeightThickness(weight: number): number {
	return 2 ** ((weight - DEFAULT_WEIGHT) / 200);
}

/**
 * The pen thickness for any weight: straight lines between the standard weights. The variable
 * font maps its weight axis the same way (with its avar table), so the preview matches the font
 * at every weight, not only at the standard ones.
 */
export function weightToThickness(weight: number): number {
	const clamped = Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, weight));
	const below = Math.min(MAX_WEIGHT - 100, Math.floor(clamped / 100) * 100);
	const t = (clamped - below) / 100;
	return standardWeightThickness(below) * (1 - t) + standardWeightThickness(below + 100) * t;
}
