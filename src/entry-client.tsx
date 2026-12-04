import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { initialState } from './state/index.ts';
import App from './ui/App.tsx';
import { familyNameFromFile } from './vector-font/jhf.ts';
import { glyphsFromDocument } from './vector-font/pageGlyphs.ts';

const rootElement = document.getElementById('root');
if (rootElement) {
	const exampleElements = document.querySelectorAll('#examples a[href]');
	const state = initialState();
	state.fontName = familyNameFromFile(location.pathname);
	glyphsFromDocument(document).forEach((glyph, i) => {
		state.glyphsById[i] = glyph;
		state.glyphsList.push(i);
	});
	for (const example of exampleElements) {
		const href = example.getAttribute('href');
		if (href) state.examples.push(href);
	}
	hydrateRoot(
		rootElement,
		<StrictMode>
			<App initialState={state} />
		</StrictMode>,
	);
}
