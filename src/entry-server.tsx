import { Buffer } from 'node:buffer';
import { Writable } from 'node:stream';
import ReactDOMServer from 'react-dom/server';
import type { State } from './state';
import App from './ui/App';

function renderReact(element: React.ReactElement): Promise<string> {
	return new Promise((resolve, reject) => {
		try {
			const { pipe } = ReactDOMServer.renderToPipeableStream(element, {
				onShellReady() {},
				onShellError(error) {
					reject(error);
				},
				onAllReady() {
					const chunks: Buffer[] = [];
					const stream = new Writable({
						write(chunk: Buffer, _encoding: string, callback: () => void) {
							chunks.push(chunk);
							callback();
						},
					});
					pipe(stream);
					stream.on('finish', () => {
						resolve(Buffer.concat(chunks).toString('utf-8'));
					});
				},
				onError(error) {
					reject(error);
				},
			});
		} catch (error) {
			reject(error);
		}
	});
}

export async function render(initialState: State) {
	return renderReact(<App initialState={initialState} />);
}
