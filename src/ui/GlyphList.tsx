import { useAddEmptyGlyph, useGlyphList } from '../state';
import { Glyph } from './Glyph';
import classes from './GlyphList.module.scss';

export interface GlyphListItem {
	id: number;
	character: string;
	value: string;
}

export function GlyphList() {
	const items = useGlyphList();
	const addEmptyGlyph = useAddEmptyGlyph();
	return (
		<ul className={classes.list}>
			{items.map((itemId) => (
				<li key={itemId} className={classes.item}>
					<Glyph itemId={itemId} />
				</li>
			))}
			<li className={classes.item}>
				<button type="button" onClick={addEmptyGlyph}>
					Add Glyph
				</button>
			</li>
		</ul>
	);
}
