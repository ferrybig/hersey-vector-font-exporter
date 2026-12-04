import { type SyntheticEvent, useEffect, useMemo, useReducer } from 'react';
import {
	useExamples,
	useGlyphList,
	useGlyphsById,
	useRenderThickness,
	useReset,
	useSetRenderThickness,
} from '../state';
import {
	downloadFont,
	exportFont,
	type FontFormat,
	familyNameFromLocation,
} from '../vector-font/exportFont';
import classes from './Nav.module.scss';

export function Nav() {
	const pages = useExamples();
	const reset = useReset();
	const setRenderThickness = useSetRenderThickness();
	const renderThickness = useRenderThickness();
	const glyphList = useGlyphList();
	const glyphsById = useGlyphsById();
	const [openedMenu, updateOpenedMenu] = useReducer<number | null, [number | null]>((state, action) => action === state ? null : action, null);
	const examplesJSX = useMemo(() => {
		return pages.map((page) => {
			let title = page;
			if (!title.startsWith('font-') || !title.endsWith('.html')) {
				throw new Error('Unexpected example page name');
			}
			title = title.slice(5, -5);
			title = title.charAt(0).toUpperCase() + title.slice(1);
			title = title.replace(/_/g, ' ');
			return (
				<li key={page} className={classes.dropdownItem}>
					<a href={page} className={classes.dropdownLink}>
						{title}
					</a>
				</li>
			);
		});
	}, [pages]);
	useEffect(() => {
		function onClick() {
			updateOpenedMenu(null);
		}
		if (openedMenu !== null) {
			document.addEventListener('click', onClick);
		}
		return () => {
			document.removeEventListener('click', onClick);
		};
	}, [openedMenu]);

	function newFile(e: SyntheticEvent) {
		//if (!navigator.onLine) {
			e.preventDefault();
			history.pushState({}, '', '/');
			reset();
		//}
	}

	async function exportAs(format: FontFormat) {
		try {
			const familyName = familyNameFromLocation(location.pathname);
			const glyphs = glyphList.map((id) => glyphsById[id]);
			const data = await exportFont(glyphs, { familyName, thickness: renderThickness }, format);
			downloadFont(data, familyName, format);
		} catch (e) {
			console.error('Font export failed:', e);
			alert(`Font export failed: ${e instanceof Error ? e.message : String(e)}`);
		}
	}

	return (
		<ul className={classes.nav}>
			<li className={openedMenu === 1 ? classes.navItemOpened : classes.navItem}>
				<button
					type="button"
					className={classes.dropdownTrigger}
					onClick={() => updateOpenedMenu(1)}
				>
					Vector Font Builder
				</button>
				<ul className={classes.dropdown}>
					<li className={classes.dropdownItem}>
						<a href="/" className={classes.dropdownLink} onClick={newFile}>
							New file
						</a>
					</li>
					<li className={classes.dropdownItem}>
						<button type="button" className={classes.dropdownLink} onClick={() => {}}>
							Open
						</button>
					</li>
					<li className={classes.dropdownItem}>
						<button type="button" className={classes.dropdownLink} onClick={() => {}}>
							Save
						</button>
					</li>
					<li className={classes.dropdownItem}>
						<button type="button" className={classes.dropdownLink} onClick={() => exportAs('otf')}>
							Export as OTF
						</button>
					</li>
					<li className={classes.dropdownItem}>
						<button type="button" className={classes.dropdownLink} onClick={() => exportAs('woff2')}>
							Export as WOFF2
						</button>
					</li>
				</ul>
			</li>
			<li className={openedMenu === 2 ? classes.navItemOpened : classes.navItem}>
				<button
					type="button"
					className={classes.dropdownTrigger}
					onClick={() => updateOpenedMenu(2)}
				>
					Hershey fonts
				</button>
				<ul id="examples" className={classes.dropdown}>
					{examplesJSX}
				</ul>
			</li>
			<li className={classes.spacer} />
			<li className={classes.navItem}>
				<label className={classes.navAction}>
					<span>Render thickness: </span>
					<input
						type="range"
						min="0.1"
						max="10"
						step="0.1"
						value={renderThickness}
						onChange={(e) => {
							const value = parseFloat(e.target.value);
							if (!isNaN(value)) {
								setRenderThickness(value);
							}
						}}
						className={classes.navInput}
					/>
				</label>
			</li>
			<li className={classes.navItem}>
				<a href="https://github.com/ferrybig/hershey-font-builder" className={classes.navLink}>
					Source code
				</a>
			</li>
		</ul>
	);
}
