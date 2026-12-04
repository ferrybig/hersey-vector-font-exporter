import { useEffect, useId, useRef, useState } from 'react';
import type { Glyph } from '../state/types';
import { characterCodePoint, isPrivateUse } from '../vector-font/characters';
import { downloadFont, exportFont, fontFileName } from '../vector-font/exportFont';
import type { Spacing } from '../vector-font/variableFont';
import { MAX_WEIGHT, MIN_WEIGHT, weightName } from '../vector-font/weight';
import classes from './ExportDialog.module.scss';
import { DownloadIcon } from './icons';

interface ExportDialogProps {
	glyphs: Glyph[];
	familyName: string;
	initialWeight: number;
	onClose: () => void;
}

type ExportResult =
	| { state: 'building' }
	| {
			state: 'ready';
			data: Uint8Array<ArrayBuffer>;
			/** The family the font was built as, so a build for other options is not shown. */
			familyName: string;
			previewFamily: string;
	  }
	| { state: 'failed'; message: string };

const PANGRAM = 'The quick brown fox jumps over the lazy dog';

/** Sample text the font can show: a pangram if it has the letters, else its own characters. */
function sampleText(glyphs: Glyph[]): string {
	const characters = glyphs.flatMap((g) => {
		const codePoint = characterCodePoint(g.character);
		return codePoint === undefined || codePoint === 0x20
			? []
			: [String.fromCodePoint(codePoint)];
	});
	const available = new Set(characters);
	if ([...PANGRAM.replace(/ /g, '')].every((c) => available.has(c))) return PANGRAM;
	// Real characters first; Private Use ones are drafting fragments in the bundled fonts.
	const ordered = [
		...characters.filter((c) => !isPrivateUse(c.codePointAt(0) ?? 0)),
		...characters.filter((c) => isPrivateUse(c.codePointAt(0) ?? 0)),
	];
	return ordered.slice(0, 40).join(' ');
}

/** A CSS string literal. */
function cssString(text: string): string {
	return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

let previewCount = 0;

/**
 * Builds the variable font and shows it before it is downloaded: sample text in the font itself
 * at any weight, and the CSS to use it on a web page.
 */
export function ExportDialog({ glyphs, familyName, initialWeight, onClose }: ExportDialogProps) {
	const dialog = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	const [result, setResult] = useState<ExportResult>({ state: 'building' });
	const [weight, setWeight] = useState(initialWeight);
	const [size, setSize] = useState(48);
	const [sample, setSample] = useState(() => sampleText(glyphs));
	const [copied, setCopied] = useState(false);
	const [spacing, setSpacing] = useState<Spacing>('proportional');
	// A monospace font gets its own family name, so it can be installed next to the other.
	const exportedFamily = spacing === 'monospace' ? `${familyName} Mono` : familyName;
	const fileName = fontFileName(exportedFamily);
	const ready = result.state === 'ready' && result.familyName === exportedFamily ? result : null;

	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	useEffect(() => {
		let cancelled = false;
		let face: FontFace | null = null;
		(async () => {
			try {
				const data = await exportFont(glyphs, { familyName: exportedFamily, spacing });
				// A fresh family name for each build, so the browser never shows an older one.
				const previewFamily = `Hershey export preview ${++previewCount}`;
				const loaded = await new FontFace(previewFamily, data, {
					weight: `${MIN_WEIGHT} ${MAX_WEIGHT}`,
				}).load();
				if (cancelled) return;
				face = loaded;
				document.fonts.add(loaded);
				setResult({ state: 'ready', data, familyName: exportedFamily, previewFamily });
			} catch (e) {
				if (cancelled) return;
				console.error('Font export failed:', e);
				setResult({ state: 'failed', message: e instanceof Error ? e.message : String(e) });
			}
		})();
		return () => {
			cancelled = true;
			if (face) document.fonts.delete(face);
		};
	}, [glyphs, exportedFamily, spacing]);

	const css = `@font-face {
	font-family: ${cssString(exportedFamily)};
	src: url(${cssString(fileName)}) format('woff2');
	font-weight: ${MIN_WEIGHT} ${MAX_WEIGHT};
	font-display: swap;
}

${spacing === 'monospace' ? 'code, pre' : 'body'} {
	font-family: ${cssString(exportedFamily)}, ${spacing === 'monospace' ? 'monospace' : 'sans-serif'};
	font-weight: ${weight};
}`;

	async function copyCss() {
		await navigator.clipboard.writeText(css);
		setCopied(true);
	}

	return (
		<dialog ref={dialog} className={classes.dialog} aria-labelledby={titleId} onClose={onClose}>
			<header className={classes.header}>
				<h2 id={titleId}>Export {exportedFamily}</h2>
				<p>One variable font file with every weight from Thin (100) to Black (900).</p>
			</header>

			<div className={classes.preview}>
				{ready ? (
					<textarea
						className={classes.sample}
						aria-label="Sample text, in the exported font"
						value={sample}
						onChange={(e) => setSample(e.target.value)}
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
						Use it on a web page: upload <code>{fileName}</code> next to your CSS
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
					disabled={!ready}
					onClick={() => {
						if (ready) downloadFont(ready.data, fileName);
					}}
				>
					<DownloadIcon /> Download {fileName}
					{ready && ` (${(ready.data.length / 1024).toFixed(1)} KB)`}
				</button>
			</footer>
		</dialog>
	);
}
