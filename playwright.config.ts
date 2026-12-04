import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 5199);

export default defineConfig({
	testDir: 'e2e',
	// On CI: annotations in the GitHub run, plus a report and traces to download when a test fails.
	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
	use: {
		baseURL: `http://localhost:${port}`,
		trace: 'retain-on-failure',
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'npm run dev',
		env: { PORT: String(port) },
		url: `http://localhost:${port}/`,
		reuseExistingServer: !process.env.CI,
	},
});
