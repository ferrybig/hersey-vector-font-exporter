import './App.css';
import { type State, StoreProvider, useFontName, useGlyphList } from '../state';
import { GlyphList } from './GlyphList';
import { Nav } from './Nav';

export interface App {
	initialState: State;
}

function FontHeading() {
	const fontName = useFontName();
	const glyphCount = useGlyphList().length;
	return (
		<header className="fontHeading">
			<h1>{fontName}</h1>
			<p>
				{glyphCount} glyphs · Vector font builder: pick a Hershey font or open your own .jhf
				file, then export it as a variable WOFF2 font with every weight from Thin to Black.
			</p>
		</header>
	);
}

function App({ initialState }: App) {
	return (
		<StoreProvider initialState={initialState}>
			<Nav />
			<main className="main">
				<FontHeading />
				<GlyphList />
			</main>
		</StoreProvider>
	);
}

export default App;
