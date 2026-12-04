import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const ReactCompilerConfig = {
	/* ... */
};

// https://vite.dev/config/
export default defineConfig({
	plugins: [
		react({
			babel: {
				plugins: [['babel-plugin-react-compiler', ReactCompilerConfig]],
			},
		}),
	],
	base: './',
	build: {
		rollupOptions: {
			input: {
				main: './index.html',
			},
		},
	},
	appType: 'mpa',
	test: {
		setupFiles: './src/entry-test.ts',
		// e2e/ holds Playwright browser tests: run them with npm run test:e2e.
		exclude: ['**/node_modules/**', 'e2e/**'],
	},
});
