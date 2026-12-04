import reactHooks from 'eslint-plugin-react-hooks';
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
	},
	// The rules of hooks plus the React Compiler's checks, which this plugin now carries.
	reactHooks.configs.flat['recommended-latest'],
);
