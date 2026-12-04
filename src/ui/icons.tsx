import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
	return (
		<svg
			viewBox="0 0 24 24"
			width="20"
			height="20"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			{children}
		</svg>
	);
}

export function FileIcon() {
	return (
		<Icon>
			<path d="M14 3H6v18h12V7z" />
			<path d="M14 3v4h4" />
		</Icon>
	);
}

export function NewFileIcon() {
	return (
		<Icon>
			<path d="M14 3H6v18h12V7z" />
			<path d="M14 3v4h4M12 11v6M9 14h6" />
		</Icon>
	);
}

export function OpenIcon() {
	return (
		<Icon>
			<path d="M4 15v5h16v-5" />
			<path d="M12 16V4M7 9l5-5 5 5" />
		</Icon>
	);
}

export function DownloadIcon() {
	return (
		<Icon>
			<path d="M4 15v5h16v-5" />
			<path d="M12 4v12M7 11l5 5 5-5" />
		</Icon>
	);
}

/** A letter A beside a small a: the font picker. */
export function FontsIcon() {
	return (
		<Icon>
			<path d="M2 19l5-14 5 14M4 14h6" />
			<circle cx="17.5" cy="16" r="3" />
			<path d="M20.5 13v6" />
		</Icon>
	);
}

/** Pen dots of growing size: the pen thickness. */
export function ThicknessIcon() {
	return (
		<Icon>
			<circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
			<circle cx="10.5" cy="12" r="2.5" fill="currentColor" stroke="none" />
			<circle cx="19" cy="12" r="4" fill="currentColor" stroke="none" />
		</Icon>
	);
}

/** Angle brackets: the raw glyph code. */
export function CodeIcon() {
	return (
		<Icon>
			<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
		</Icon>
	);
}

export function SourceIcon() {
	return (
		<Icon>
			<circle cx="6" cy="5" r="2" />
			<circle cx="6" cy="19" r="2" />
			<circle cx="18" cy="7" r="2" />
			<path d="M6 7v10M18 9c0 5-6 4-11 8.5" />
		</Icon>
	);
}

export function ChevronIcon() {
	return (
		<svg
			viewBox="0 0 24 24"
			width="14"
			height="14"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.5"
			aria-hidden="true"
		>
			<path d="M6 9l6 6 6-6" />
		</svg>
	);
}
