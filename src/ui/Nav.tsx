import {
	type ChangeEvent,
	type SyntheticEvent,
	useEffect,
	useMemo,
	useReducer,
	useRef,
} from 'react';
import {
	useAdvancedEditorMode,
	useExamples,
	useFontName,
	useFontWeight,
	useGlyphList,
	useGlyphsById,
	useLoadFont,
	useReset,
	useSetAdvancedEditorMode,
	useSetFontWeight,
} from '../state';
import { downloadFont, exportFont, type FontFormat } from '../vector-font/exportFont';
import { familyNameFromFile, jhfToGlyphs } from '../vector-font/jhf';
import { MAX_WEIGHT, MIN_WEIGHT, WEIGHT_NAMES, weightName } from '../vector-font/weight';
import {
	ChevronIcon,
	CodeIcon,
	DownloadIcon,
	FileIcon,
	FontsIcon,
	NewFileIcon,
	OpenIcon,
	SourceIcon,
	ThicknessIcon,
} from './icons';
import classes from './Nav.module.scss';

const Menu = { File: 1, Fonts: 2 } as const;
type Menu = (typeof Menu)[keyof typeof Menu];

export function Nav() {
	const pages = useExamples();
	const reset = useReset();
	const loadFont = useLoadFont();
	const fontName = useFontName();
	const setFontWeight = useSetFontWeight();
	const fontWeight = useFontWeight();
	const advancedEditorMode = useAdvancedEditorMode();
	const setAdvancedEditorMode = useSetAdvancedEditorMode();
	const glyphList = useGlyphList();
	const glyphsById = useGlyphsById();
	const fileInput = useRef<HTMLInputElement>(null);
	const [openedMenu, updateOpenedMenu] = useReducer<Menu | null, [Menu | null]>(
		(state, action) => (action === state ? null : action),
		null,
	);
	const examplesJSX = useMemo(() => {
		return pages.map((page) => {
			if (!page.startsWith('font-') || !page.endsWith('.html')) {
				throw new Error('Unexpected example page name');
			}
			const title = familyNameFromFile(page).replace(/^Hershey /, '');
			const current = familyNameFromFile(page) === fontName;
			return (
				<li key={page} className={classes.dropdownItem}>
					<a
						href={page}
						className={current ? classes.dropdownLinkCurrent : classes.dropdownLink}
						aria-current={current ? 'page' : undefined}
					>
						{title}
					</a>
				</li>
			);
		});
	}, [pages, fontName]);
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
		e.preventDefault();
		history.pushState({}, '', '/');
		reset();
	}

	async function openFiles(e: ChangeEvent<HTMLInputElement>) {
		const files = Array.from(e.target.files ?? []);
		e.target.value = '';
		const jhf =
			files.find((f) => /\.jhf$/i.test(f.name)) ??
			files.find((f) => !/\.json$/i.test(f.name));
		if (!jhf) {
			alert('Choose a Hershey font file (.jhf).');
			return;
		}
		try {
			// A .json file chosen together with the font lists the character of each glyph.
			const json = files.find((f) => /\.json$/i.test(f.name));
			const characters: string[] | undefined = json
				? JSON.parse(await json.text())
				: undefined;
			const glyphs = jhfToGlyphs(await jhf.text(), characters);
			if (glyphs.length === 0) throw new Error('The file contains no glyphs.');
			history.pushState({}, '', '/');
			loadFont(familyNameFromFile(jhf.name), glyphs);
		} catch (error) {
			alert(
				`Could not open ${jhf.name}: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}

	async function exportAs(format: FontFormat) {
		try {
			const glyphs = glyphList.map((id) => glyphsById[id]);
			const data = await exportFont(
				glyphs,
				{ familyName: fontName, weight: fontWeight },
				format,
			);
			downloadFont(data, `${fontName}-${weightName(fontWeight)}`, format);
		} catch (e) {
			console.error('Font export failed:', e);
			alert(`Font export failed: ${e instanceof Error ? e.message : String(e)}`);
		}
	}

	return (
		<nav className={classes.bar}>
			<ul className={classes.nav}>
				<li className={openedMenu === Menu.File ? classes.navItemOpened : classes.navItem}>
					<button
						type="button"
						className={classes.dropdownTrigger}
						aria-haspopup="menu"
						aria-expanded={openedMenu === Menu.File}
						onClick={() => updateOpenedMenu(Menu.File)}
					>
						<FileIcon /> File <ChevronIcon />
					</button>
					<ul className={classes.dropdown}>
						<li className={classes.dropdownItem}>
							<a href="/" className={classes.dropdownLink} onClick={newFile}>
								<NewFileIcon /> New font
							</a>
						</li>
						<li className={classes.dropdownItem}>
							<button
								type="button"
								className={classes.dropdownLink}
								onClick={() => fileInput.current?.click()}
							>
								<OpenIcon /> Open .jhf file…
							</button>
						</li>
						<li>
							<hr className={classes.dropdownSeparator} />
						</li>
						<li className={classes.dropdownItem}>
							<button
								type="button"
								className={classes.dropdownLink}
								onClick={() => exportAs('woff2')}
							>
								<DownloadIcon /> Export as WOFF2
							</button>
						</li>
						<li className={classes.dropdownItem}>
							<button
								type="button"
								className={classes.dropdownLink}
								onClick={() => exportAs('otf')}
							>
								<DownloadIcon /> Export as OTF
							</button>
						</li>
					</ul>
				</li>
				<li className={openedMenu === Menu.Fonts ? classes.navItemOpened : classes.navItem}>
					<button
						type="button"
						className={classes.dropdownTrigger}
						aria-haspopup="menu"
						aria-expanded={openedMenu === Menu.Fonts}
						onClick={() => updateOpenedMenu(Menu.Fonts)}
					>
						<FontsIcon /> Hershey fonts <ChevronIcon />
					</button>
					<ul id="examples" className={classes.dropdown}>
						{examplesJSX}
					</ul>
				</li>
				<li className={classes.spacer} />
				<li className={classes.navItem}>
					<label className={classes.navAction} title="Font weight: the pen thickness">
						<ThicknessIcon />
						<span className={classes.visuallyHidden}>Font weight</span>
						<input
							type="range"
							min={MIN_WEIGHT}
							max={MAX_WEIGHT}
							step="10"
							list="font-weights"
							value={fontWeight}
							onChange={(e) => {
								const value = parseInt(e.target.value, 10);
								if (!Number.isNaN(value)) {
									setFontWeight(value);
								}
							}}
							className={classes.navInput}
						/>
						<datalist id="font-weights">
							{Object.keys(WEIGHT_NAMES).map((weight) => (
								<option key={weight} value={weight} />
							))}
						</datalist>
						<output className={classes.navValue}>
							{/* Fixed width: the label must not resize, or the slider moves under the mouse. */}
							<span className={classes.navValueNumber}>{fontWeight}</span>
							<span className={classes.navValueName}>
								{/* Every name, invisible in the same grid cell: the cell is as wide as the widest. */}
								{Object.values(WEIGHT_NAMES).map((name) => (
									<span
										key={name}
										className={classes.navValueSizer}
										aria-hidden="true"
									>
										{name}
									</span>
								))}
								<span>{weightName(fontWeight)}</span>
							</span>
						</output>
					</label>
				</li>
				<li className={classes.navItem}>
					<button
						type="button"
						className={
							advancedEditorMode ? classes.iconButtonActive : classes.iconButton
						}
						aria-pressed={advancedEditorMode}
						title="Edit the raw Hershey glyph code"
						onClick={() => setAdvancedEditorMode(!advancedEditorMode)}
					>
						<CodeIcon />
						<span className={classes.visuallyHidden}>Edit glyph code</span>
					</button>
				</li>
				<li className={classes.navItem}>
					<button
						type="button"
						className={classes.navButton}
						onClick={() => fileInput.current?.click()}
					>
						<OpenIcon /> Open
					</button>
				</li>
				<li className={classes.navItem}>
					<button
						type="button"
						className={classes.navButtonPrimary}
						onClick={() => exportAs('woff2')}
					>
						<DownloadIcon /> Export WOFF2
					</button>
				</li>
				<li className={classes.navItem}>
					<a
						href="https://github.com/ferrybig/hershey-font-builder"
						className={classes.iconButton}
						title="Source code"
					>
						<SourceIcon />
						<span className={classes.visuallyHidden}>Source code</span>
					</a>
				</li>
			</ul>
			<input
				ref={fileInput}
				type="file"
				accept=".jhf,.json"
				multiple
				hidden
				onChange={openFiles}
			/>
		</nav>
	);
}
