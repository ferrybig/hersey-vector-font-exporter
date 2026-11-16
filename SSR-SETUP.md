# Server-Side Rendering (SSR) Setup

This project supports SSR with multiple HTML pages using Vite, and builds to static pre-rendered HTML files.

## Development

```bash
npm run dev
```

This starts the Express server with Vite middleware. The app will be available at `http://localhost:5173`.

## Production Build

```bash
npm run build
```

The build process:
1. Builds the client bundle with SSR manifest (`build:client`)
2. Builds the server entry points for each page (`build:server`)
3. Pre-renders all pages to static HTML files (`build:ssg`)

The final output is in `dist/static/` with fully rendered HTML files that can be served as static files.

## Preview

```bash
# Preview the static build
npm run preview:static

# Or run with Node.js SSR server (requires dist/client and dist/server)
npm run preview
```

## Adding New Pages

To add a new page:

1. **Create an HTML file** in the root (e.g., `newpage.html`):
```html
<!doctype html>
<html lang="en">
	<head>
		<meta charset="UTF-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1.0" />
		<title>New Page</title>
		<!--app-head-->
	</head>
	<body>
		<div id="root"><!--app-html--></div>
		<script type="module" src="/src/entry-client-newpage.tsx"></script>
	</body>
</html>
```

2. **Create a React component** (e.g., `src/NewPage.tsx`):
```tsx
function NewPage() {
	return <h1>New Page</h1>
}

export default NewPage
```

3. **Create a client entry** (e.g., `src/entry-client-newpage.tsx`):
```tsx
import './index.css'
import { hydrateRoot } from 'react-dom/client'
import NewPage from './NewPage'

const rootElement = document.getElementById('root')
if (rootElement) {
	hydrateRoot(rootElement, <NewPage />)
}
```

4. **Create a server entry** (e.g., `src/entry-server-newpage.tsx`):
```tsx
import ReactDOMServer from 'react-dom/server'
import NewPage from './NewPage'

export function render() {
	const html = ReactDOMServer.renderToString(<NewPage />)
	return { html }
}
```

5. **Update `pages.config.js`** to add the new page:
```javascript
export const pages = {
	'/': {
		template: 'index.html',
		entry: '/src/entry-server.tsx',
	},
	'/about': {
		template: 'about.html',
		entry: '/src/entry-server-about.tsx',
	},
	'/newpage': { // Add this
		template: 'newpage.html',
		entry: '/src/entry-server-newpage.tsx',
	},
}
```

6. **Update `vite.config.ts`** to include the new page:
```typescript
build: {
	rollupOptions: {
		input: {
			main: './index.html',
			about: './about.html',
			newpage: './newpage.html', // Add this
		},
	},
},
```

7. **Update `build-server.js`** to include the new server entry:
```javascript
const serverEntries = [
	{ entry: 'src/entry-server.tsx', output: 'entry-server.js' },
	{ entry: 'src/entry-server-about.tsx', output: 'entry-server-about.js' },
	{ entry: 'src/entry-server-newpage.tsx', output: 'entry-server-newpage.js' }, // Add this
]
```

## Output

After running `npm run build`, the `dist/static/` directory will contain:
- Pre-rendered HTML files with server-side rendered content baked in
- All client-side JavaScript and CSS assets
- Ready to deploy to any static hosting service (GitHub Pages, Netlify, Vercel, etc.)

## Example Pages

- `/` - Main page (index.html)
- `/about` - About page (about.html)
