import fs from 'node:fs';
import express from 'express';

// const isProduction = process.env.NODE_ENV === 'production'
const port: number = parseInt(process.env.PORT || '5173', 10);
const base = process.env.BASE || '/';

// Create http server
const app = express();

const { createServer } = await import('vite');
const vite = await createServer({
	server: { middlewareMode: true },
	appType: 'custom',
	base,
});
app.use(vite.middlewares);

// Serve HTML pages
app.use(async (req, res) => {
	try {
		let url = req.originalUrl.replace(base, '');
		if (url.startsWith('/')) {
			url = url.substring(1);
		}

		const { pages } = await vite.ssrLoadModule('./pages.config.ts');
		const pagesConfig = await pages();

		// Determine which page to serve
		const pageConfig = pagesConfig[url] || pagesConfig[`${url}index.html`];

		if (!pageConfig) {
			res.status(404).end('Not found');
			return;
		}

		// Always read fresh template in development
		let template = fs.readFileSync(`./index.html`, 'utf-8');
		template.replaceAll(/\n\w*/g, ''); // Remove indentation
		template = await vite.transformIndexHtml(url, template);
		const render = (await vite.ssrLoadModule('src/entry-server.tsx')).render;

		const config = await pageConfig();
		const rendered = await render(config);

		const html = template
			.replace(`<!--app-html-->`, rendered ?? '');

		res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
	} catch (e) {
		const asError = e as Error;
		vite?.ssrFixStacktrace(asError);
		console.log(asError.stack);
		res.status(500).end(asError.stack);
	}
});

// Start http server
app.listen(port, '::', () => {
	console.log(`Server started at http://localhost:${port}`);
});
