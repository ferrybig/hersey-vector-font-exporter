import fs from 'node:fs/promises';
import { initialState, type State } from './src/state/types.ts';
import { familyNameFromFile, jhfToGlyphs } from './src/vector-font/jhf.ts';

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
	const textPromise = fs.readFile(path, 'utf-8');
	const characters = await processJson(path.replace('.jhf', '.json'));
	const glyphs = jhfToGlyphs(await textPromise, characters.length > 0 ? characters : undefined);
	const state = initialState();
	state.fontName = familyNameFromFile(path);
	for (let i = 0; i < glyphs.length; i++) {
		state.glyphsById[i] = glyphs[i];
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
		character: 'H',
	};
	state.glyphsById[1] = {
		value: '12345 22G]KFK[ RKFLFL[K[ RYFXFX[Y[ RYFY[ RLPXP RLQXQ',
		character: 'I',
	};
	return state;
}

function addExamples(base: State, examples: string[]): State {
	return {
		...base,
		examples,
	};
}

export async function pages(): Promise<Record<string, () => Promise<State>>> {
	const files = await fs.readdir('hershey');
	const jhfFiles = files.filter((file) => file.endsWith('.jhf'));
	const map: Record<string, () => Promise<State>> = {};
	const examples = jhfFiles.map((e) => `font-${e.replace(/.jhf$/, '.html')}`);
	map['index.html'] = () => Promise.resolve(addExamples(indexPage(), examples));
	for (const filename of jhfFiles) {
		map[`font-${filename.replace(/.jhf$/, '.html')}`] = async () =>
			addExamples(await processFile(`hershey/${filename}`), examples);
	}
	return map;
}
