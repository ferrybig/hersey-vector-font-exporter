import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { initialState } from './state/index.ts';
import App from './ui/App.tsx';
import { familyNameFromFile } from './vector-font/jhf.ts';

const rootElement = document.getElementById('root');
if (rootElement) {
	const characterElements = document.querySelectorAll('[name=character]');
	const pathElements = document.querySelectorAll('[name=path]');
	const exampleElements = document.querySelectorAll('#examples a[href]');
	const length = Math.min(characterElements.length, pathElements.length);
	const state = initialState();
	state.fontName = familyNameFromFile(location.pathname);
	for (let i = 0; i < length; i++) {
		const characterElement = characterElements[i] as HTMLInputElement;
		const pathElement = pathElements[i] as HTMLTextAreaElement;
		state.glyphsById[i] = {
			character: characterElement.value,
			value: pathElement.value,
		};
		state.glyphsList.push(i);
	}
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
