import fs from 'node:fs/promises';
import { initialState, type State } from './src/state/types.ts';

async function processDataFile(path: string): Promise<string[]> {
	const content = await fs.readFile(path, 'utf-8');
	return content.split('\n').filter(line => line.length > 0);
}
async function processJson(path: string): Promise<string[]> {
	try {
		const content = await fs.readFile(path, 'utf-8');
		return JSON.parse(content);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			return [];
		}
		throw error;
	}
}
async function processFile(path: string): Promise<State> {
	const dataArrayPromise = processDataFile(path);
	const charactersArray = await processJson(path.replace('.jhf', '.json'));
	const state = initialState();
	const dataArray = await dataArrayPromise;
	for (let i = 0; i < dataArray.length; i++) {
		state.glyphsById[i] = {
			character: charactersArray[i] || '',
			value: dataArray[i],
		};
		state.glyphsList.push(i);
	}
	return state;
}

function indexPage(): State {
	const state = initialState();
	state.glyphsList.push(0);
	state.glyphsList.push(1);
	state.glyphsById[0] = {
		value: '12345 22G]KFK[ RKFLFL[K[ RYFXFX[Y[ RYFY[ RLPXP RLQXQ',
		character: 'H'
	}
	state.glyphsById[1] = {
		value: '12345 22G]KFK[ RKFLFL[K[ RYFXFX[Y[ RYFY[ RLPXP RLQXQ',
		character: 'I'
	}
	return state;
}

function addExamples(base: State, examples: string[]): State {
	return {
		...base,
		examples
	}
}

export async function pages(): Promise<Record<string, () => Promise<State>>> {
	const files = await fs.readdir('hershey');
	const jhfFiles = files.filter((file) => file.endsWith('.jhf'));
	const map: Record<string, () => Promise<State>> = {};
	const examples = jhfFiles.map(e => `font-${e.replace(/.jhf$/, '.html')}`);
	map['index.html'] = () => Promise.resolve(addExamples(indexPage(), examples));
	for (const filename of jhfFiles) {
		map[`font-${filename.replace(/.jhf$/, '.html')}`] = async () => addExamples(await processFile(`hershey/${filename}`), examples);
	}
	return map;
}
