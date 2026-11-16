import fs from 'node:fs/promises';
import path from 'node:path';
import url from 'node:url';
// @ts-expect-error - dynamically generated file
import { render } from './dist/server/entry-server.js';
import { pages } from './pages.config.ts';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

async function renderPage(template: Promise<string>, p: string, state: Promise<unknown>) {
	try {
		const rendered = await render(await state);
		const html = (await template)
			.replace(`<!--app-html-->`, rendered ?? '');
		await fs.writeFile(path.join(__dirname, 'dist', 'static', p), html);
		console.log(`Prerendered: ${p}`);
	} catch (err) {
		console.error(`Prerender error: ${(err as Error).message}`);
		throw new Error(`Error prerendering ${p}: ${(err as Error).message}`, { cause: err });
	}
}
async function readTemplate(): Promise<string> {
	var template = await fs.readFile(path.join(__dirname, 'dist', 'client', 'index.html'), 'utf-8');
	return template.replaceAll(/\n\w*/g, ''); // Remove indentation
}

const templatePromise = readTemplate();
const pagesConfigPromise = pages();


try {
	await fs.rm('dist/static', { recursive: true });
} catch {}
await fs.mkdir('dist/static', { recursive: true });
const copyPromise = fs.cp('dist/client/', 'dist/static/', {
	recursive: true,
	filter(source) {
		return !source.endsWith('index.html');
	},
});
const pagesConfig = await pagesConfigPromise;
const res = await Promise.allSettled([
	copyPromise,
	...Object.entries(pagesConfig).map(([p, state]) => renderPage(templatePromise, p, state())),
]);
var total = 0;
var error = 0;
for (const r of res) {
	if (r.status === 'rejected') {
		console.error(r.reason);
		process.exitCode = 1;
		error++;
	}
	total++;
}

if(error === 0) {
	console.log(total +  " rendered");
} else {
	console.error(total + " rendered, where " + error + " in error")
}
