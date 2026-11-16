# Hershey Font Builder

A web-based tool for building and editing Hershey vector fonts.

## Development

```bash
npm install
npm run dev
```

The development server will start at `http://localhost:5173`.

## Build

```bash
npm run build
```

This creates a production build with server-side rendering (SSR). The build process:

1. **Client Build** - Bundles the client-side JavaScript and CSS
2. **Server Build** - Compiles the SSR entry points for each page
3. **Static Site Generation** - Pre-renders all pages to static HTML with React content baked in

The final output is in `dist/static/` and contains:
- Fully pre-rendered HTML files
- Optimized JavaScript bundles
- CSS assets
- All static resources

## Preview

Preview the static build:
```bash
npm run preview:static
```

Or run with the Node.js SSR server:
```bash
npm run preview
```

## Deployment

Deploy the contents of `dist/static/` to any static hosting service:
- GitHub Pages
- Netlify
- Vercel
- AWS S3
- Cloudflare Pages
- etc.

## Project Structure

- `/src` - Source code
  - `App.tsx` - Main application component
  - `entry-client.tsx` - Client-side hydration entry
  - `entry-server.tsx` - Server-side rendering entry
- `/public/hershey` - Hershey font files (.jhf)
- `server.js` - Development server with Vite middleware
- `prerender.js` - Static site generation script
- `build-server.js` - Server build orchestration

## Adding New Pages

See [SSR-SETUP.md](./SSR-SETUP.md) for detailed instructions on adding new pages.
