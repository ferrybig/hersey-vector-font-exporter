import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 5199);

export default defineConfig({
	testDir: 'e2e',
	use: {
		baseURL: `http://localhost:${port}`,
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'npm run dev',
		env: { PORT: String(port) },
		url: `http://localhost:${port}/`,
		reuseExistingServer: !process.env.CI,
	},
});
