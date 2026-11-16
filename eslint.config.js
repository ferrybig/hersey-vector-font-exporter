import reactCompiler from 'eslint-plugin-react-compiler';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	{
		ignores: [
			'dist',
			'node_modules',
			'sitemap-redirect-builder',
			'**/*.config.js',
			'**/*.config.ts',
		],
	},
	{
		files: ['**/*.{ts,tsx,js,jsx}'],
		languageOptions: {
			parser: tseslint.parser,
		},
		plugins: {
			'react-compiler': reactCompiler,
		},
		rules: {
			'react-compiler/react-compiler': 'error',
		},
	},
);
