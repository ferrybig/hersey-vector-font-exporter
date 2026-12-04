import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Glyph } from '../state/types';
import { characterCodePoint, isPrivateUse } from '../vector-font/characters';
import { downloadFile, fileStem } from '../vector-font/exportFont';
import {
	assignCharacters,
	type ExportedFile,
	exportFamily,
	type FamilyMember,
	familyCss,
	unicodeRange,
} from '../vector-font/fontFamily';
import { familyNameFromFile } from '../vector-font/jhf';
import { fetchBundledFont } from '../vector-font/pageGlyphs';
import type { Spacing } from '../vector-font/variableFont';
import { MAX_WEIGHT, MIN_WEIGHT, weightName } from '../vector-font/weight';
import { zip } from '../vector-font/zip';
import classes from './ExportDialog.module.scss';
import { DownloadIcon } from './icons';

interface ExportDialogProps {
	glyphs: Glyph[];
	familyName: string;
	/** The bundled font pages, such as font-greek.html, whose characters can be added. */
	examples: string[];
	initialWeight: number;
	onClose: () => void;
}

type ExportResult =
	| { state: 'building' }
	| {
			state: 'ready';
			files: ExportedFile[];
			/** What the files were built for, so a build for other options is not shown. */
			key: string;
			previewFamily: string;
	  }
	| { state: 'failed'; message: string };

const PANGRAM = 'The quick brown fox jumps over the lazy dog';

function characters(glyphs: Glyph[]): string[] {
	const result = glyphs.flatMap((g) => {
		const codePoint = characterCodePoint(g.character);
		return codePoint === undefined || codePoint === 0x20
			? []
			: [String.fromCodePoint(codePoint)];
	});
	// Real characters first; Private Use ones are drafting fragments in the bundled fonts.
	const isPua = (c: string) => isPrivateUse(c.codePointAt(0) ?? 0);
	return [...result.filter((c) => !isPua(c)), ...result.filter(isPua)];
}

/** Sample text the font can show: a pangram if it has the letters, else its own characters. */
function sampleText(glyphs: Glyph[]): string {
	const available = characters(glyphs);
	const set = new Set(available);
	if ([...PANGRAM.replace(/ /g, '')].every((c) => set.has(c))) return PANGRAM;
	return available.slice(0, 40).join(' ');
}

let previewCount = 0;

/**
 * Builds the variable font and shows it before it is downloaded: sample text in the font itself
 * at any weight, and the CSS to use it on a web page. Other bundled fonts can add the characters
 * this one lacks, each as its own file with a unicode-range.
 */
export function ExportDialog({
	glyphs,
	familyName,
	examples,
	initialWeight,
	onClose,
}: ExportDialogProps) {
	const dialog = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	const [result, setResult] = useState<ExportResult>({ state: 'building' });
	const [weight, setWeight] = useState(initialWeight);
	const [size, setSize] = useState(48);
	const [editedSample, setEditedSample] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);
	const [spacing, setSpacing] = useState<Spacing>('proportional');
	/** Pages of the fonts added to the family, in the order they were picked. */
	const [added, setAdded] = useState<string[]>([]);
	const [loadedFonts, setLoadedFonts] = useState<Record<string, Glyph[] | Error>>({});

	// A monospace font gets its own family name, so it can be installed next to the other.
	const withSpacing = (name: string) => (spacing === 'monospace' ? `${name} Mono` : name);
	const exportedFamily = withSpacing(familyName);
	const otherFonts = examples.filter((page) => familyNameFromFile(page) !== familyName);

	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	useEffect(() => {
		for (const page of added) {
			if (page in loadedFonts) continue;
			fetchBundledFont(page).then(
				(font) => setLoadedFonts((fonts) => ({ ...fonts, [page]: font.glyphs })),
				(error: unknown) =>
					setLoadedFonts((fonts) => ({
						...fonts,
						[page]: error instanceof Error ? error : new Error(String(error)),
					})),
			);
		}
	}, [added, loadedFonts]);

	const members = useMemo<FamilyMember[]>(() => {
		const suffix = spacing === 'monospace' ? ' Mono' : '';
		const extra = added.flatMap((page) => {
			const fontGlyphs = loadedFonts[page];
			return Array.isArray(fontGlyphs)
				? [{ familyName: familyNameFromFile(page) + suffix, glyphs: fontGlyphs }]
				: [];
		});
		return [{ familyName: exportedFamily, glyphs }, ...extra];
	}, [added, loadedFonts, glyphs, exportedFamily, spacing]);
	const assigned = useMemo(() => assignCharacters(members), [members]);
	const buildKey = members.map((m) => m.familyName).join('\n');
	const ready = result.state === 'ready' && result.key === buildKey ? result : null;

	useEffect(() => {
		let cancelled = false;
		const faces: FontFace[] = [];
		(async () => {
			try {
				const files = await exportFamily(members, spacing);
				// A fresh family name for each build, so the browser never shows an older one.
				const previewFamily = `Hershey export preview ${++previewCount}`;
				const loaded = await Promise.all(
					files.map((file) =>
						new FontFace(previewFamily, file.data, {
							weight: `${MIN_WEIGHT} ${MAX_WEIGHT}`,
							unicodeRange:
								files.length > 1 ? unicodeRange(file.codePoints) : undefined,
						}).load(),
					),
				);
				if (cancelled) return;
				for (const face of loaded) {
					faces.push(face);
					document.fonts.add(face);
				}
				setResult({ state: 'ready', files, key: buildKey, previewFamily });
			} catch (e) {
				if (cancelled) return;
				console.error('Font export failed:', e);
				setResult({ state: 'failed', message: e instanceof Error ? e.message : String(e) });
			}
		})();
		return () => {
			cancelled = true;
			for (const face of faces) document.fonts.delete(face);
		};
	}, [members, spacing, buildKey]);

	// The main font's sample, then a few characters from each added font.
	const sample =
		editedSample ??
		[
			sampleText(assigned[0]),
			...assigned.slice(1).map((g) => characters(g).slice(0, 24).join(' ')),
		]
			.filter(Boolean)
			.join('\n');
	const files = ready?.files ?? [];
	const css = familyCss(
		exportedFamily,
		files.length > 0
			? files
			: [{ fileName: `${fileStem(exportedFamily)}[wght].woff2`, codePoints: [] }],
		spacing,
		weight,
	);
	const download =
		files.length > 1
			? {
					fileName: `${fileStem(exportedFamily)}-fonts.zip`,
					type: 'application/zip',
					data: () =>
						zip([
							...files.map((f) => ({ name: f.fileName, data: f.data })),
							{ name: 'fonts.css', data: new TextEncoder().encode(`${css}\n`) },
						]),
				}
			: files.length === 1
				? { fileName: files[0].fileName, type: 'font/woff2', data: () => files[0].data }
				: null;
	const downloadSize = files.reduce((sum, f) => sum + f.data.length, 0);

	async function copyCss() {
		await navigator.clipboard.writeText(css);
		setCopied(true);
	}

	function toggleFont(page: string, checked: boolean) {
		setAdded((pages) => (checked ? [...pages, page] : pages.filter((p) => p !== page)));
		setEditedSample(null);
	}

	return (
		<dialog ref={dialog} className={classes.dialog} aria-labelledby={titleId} onClose={onClose}>
			<header className={classes.header}>
				<h2 id={titleId}>Export {exportedFamily}</h2>
				<p>
					{files.length > 1
						? `${files.length} variable font files, one family`
						: 'One variable font file'}{' '}
					with every weight from Thin (100) to Black (900).
				</p>
			</header>

			<div className={classes.preview}>
				{ready ? (
					<textarea
						className={classes.sample}
						aria-label="Sample text, in the exported font"
						value={sample}
						onChange={(e) => setEditedSample(e.target.value)}
						spellCheck={false}
						style={{
							fontFamily: `'${ready.previewFamily}'`,
							fontWeight: weight,
							fontSize: `${size}px`,
						}}
					/>
				) : (
					<p
						className={classes.status}
						role={result.state === 'failed' ? 'alert' : 'status'}
					>
						{result.state === 'failed'
							? `Font export failed: ${result.message}`
							: 'Building the font…'}
					</p>
				)}
			</div>

			<fieldset className={classes.spacing}>
				<legend>Spacing</legend>
				<label>
					<input
						type="radio"
						name="spacing"
						checked={spacing === 'proportional'}
						onChange={() => setSpacing('proportional')}
					/>
					Proportional, with kerning <small>for body text</small>
				</label>
				<label>
					<input
						type="radio"
						name="spacing"
						checked={spacing === 'monospace'}
						onChange={() => setSpacing('monospace')}
					/>
					Monospace <small>every glyph equally wide, for code and tables</small>
				</label>
			</fieldset>

			<details className={classes.combine} open={added.length > 0 || undefined}>
				<summary>
					Add characters from other Hershey fonts
					{added.length > 0 && ` (${added.length})`}
				</summary>
				<p className={classes.hint}>
					Each font adds only the characters the fonts before it lack, as its own file.
					The CSS lists every file under one family name with a unicode-range, so browsers
					download only the files a page needs.
				</p>
				<ul className={classes.fontList}>
					{otherFonts.map((page) => {
						const index = added.indexOf(page);
						const loaded = loadedFonts[page];
						const memberIndex = members.findIndex(
							(m) => m.familyName === withSpacing(familyNameFromFile(page)),
						);
						const status =
							index < 0
								? null
								: loaded instanceof Error
									? 'could not load'
									: memberIndex < 0
										? 'loading…'
										: assigned[memberIndex].length === 0
											? 'adds nothing'
											: `+${assigned[memberIndex].length}`;
						return (
							<li key={page}>
								<label>
									<input
										type="checkbox"
										checked={index >= 0}
										onChange={(e) => toggleFont(page, e.target.checked)}
									/>
									{familyNameFromFile(page).replace(/^Hershey /, '')}
									{status && <small>{status}</small>}
								</label>
							</li>
						);
					})}
				</ul>
			</details>

			<div className={classes.controls}>
				<label className={classes.control}>
					<span>Weight</span>
					<input
						type="range"
						min={MIN_WEIGHT}
						max={MAX_WEIGHT}
						step="10"
						value={weight}
						onChange={(e) => setWeight(Number(e.target.value))}
					/>
					{/* After the slider, so its changing width never moves the slider. */}
					<output className={classes.value}>
						{weight} {weightName(weight)}
					</output>
				</label>
				<label className={classes.control}>
					<span>Size</span>
					<input
						type="range"
						min="12"
						max="120"
						value={size}
						onChange={(e) => setSize(Number(e.target.value))}
					/>
					<output className={classes.value}>{size}px</output>
				</label>
			</div>

			<section className={classes.cssSection} aria-label="CSS">
				<div className={classes.cssHeader}>
					<span>
						{files.length > 1 ? (
							<>
								Use it on a web page: upload the font files from the zip next to
								your CSS (the zip has this CSS as <code>fonts.css</code>)
							</>
						) : (
							<>
								Use it on a web page: upload{' '}
								<code>{download?.fileName ?? fileStem(exportedFamily)}</code> next
								to your CSS
							</>
						)}
					</span>
					<button type="button" className={classes.button} onClick={copyCss}>
						{copied ? 'Copied' : 'Copy CSS'}
					</button>
				</div>
				<pre className={classes.css}>
					<code>{css}</code>
				</pre>
			</section>

			<footer className={classes.footer}>
				<button
					type="button"
					className={classes.button}
					onClick={() => dialog.current?.close()}
				>
					Close
				</button>
				<button
					type="button"
					className={classes.primaryButton}
					disabled={!download}
					onClick={() => {
						if (download)
							downloadFile(download.data(), download.fileName, download.type);
					}}
				>
					<DownloadIcon /> Download {download?.fileName ?? 'font'}
					{download && ` (${(downloadSize / 1024).toFixed(1)} KB)`}
				</button>
			</footer>
		</dialog>
	);
}
