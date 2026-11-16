import './App.css';
import { type State, StoreProvider } from '../state';
import { GlyphList } from './GlyphList';
import { Nav } from './Nav';

export interface App {
	initialState: State;
}

function App({ initialState }: App) {
	return (
		<StoreProvider initialState={initialState}>
			<h1>Vector font builder</h1>
			<Nav/>
			<label>
				<input
					type="checkbox"
					//checked={advancedEditorMode}
					//onChange={(e) => setAdvancedEditorMode(e.target.checked)}
				/>
				Advanced Editor Mode
			</label>
			<h2>Glyphs</h2>
			<GlyphList />
		</StoreProvider>
	);
}

export default App;
