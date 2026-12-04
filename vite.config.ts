import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
	plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
	base: './',
	build: {
		rolldownOptions: {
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
