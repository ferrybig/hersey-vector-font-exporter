import fs from 'node:fs';
import { expect, test } from '@playwright/test';

test('previews and exports a variable WOFF2 font that renders at every weight', async ({
	page,
}) => {
	await page.goto('/font-futural.html');
	await page.getByRole('button', { name: 'Export WOFF2' }).click();
	const dialog = page.getByRole('dialog', { name: 'Export Hershey Futural' });
	await expect(dialog.getByRole('textbox', { name: /Sample text/ })).toHaveValue(
		'The quick brown fox jumps over the lazy dog',
	);
	await expect(dialog.getByText('font-weight: 100 900;')).toBeVisible();

	const downloadPromise = page.waitForEvent('download');
	await dialog.getByRole('button', { name: /^Download/ }).click();
	const download = await downloadPromise;
	expect(download.suggestedFilename()).toBe('HersheyFutural[wght].woff2');

	const font = fs.readFileSync(await download.path()).toString('base64');
	const widths = await page.evaluate(async (base64) => {
		const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
		const face = new FontFace('Exported', data, { weight: '100 900' });
		document.fonts.add(await face.load());
		const span = document.createElement('span');
		span.textContent = 'Hamburgefonstiv';
		span.style.font = '100px Exported';
		document.body.append(span);
		const result: Record<number, number> = {};
		for (const weight of [100, 400, 700, 900]) {
			span.style.fontWeight = String(weight);
			result[weight] = span.getBoundingClientRect().width;
		}
		return result;
	}, font);

	// Thicker pens widen every glyph by the pen size, so the text grows with the weight.
	expect(widths[100]).toBeLessThan(widths[400]);
	expect(widths[400]).toBeLessThan(widths[700]);
	expect(widths[700]).toBeLessThan(widths[900]);
});

test('exports a monospace font in which every glyph is equally wide', async ({ page }) => {
	await page.goto('/font-futural.html');
	await page.getByRole('button', { name: 'Export WOFF2' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('radio', { name: /Monospace/ }).check();
	await expect(dialog.getByRole('heading')).toHaveText('Export Hershey Futural Mono');
	const download = dialog.getByRole('button', { name: /^Download HersheyFuturalMono\[wght\]/ });
	await expect(download).toBeEnabled();

	// The preview is drawn in the font that will be downloaded.
	const sample = dialog.getByRole('textbox', { name: /Sample text/ });
	const widths = await sample.evaluate((textarea: HTMLTextAreaElement) => {
		const canvas = document.createElement('canvas').getContext('2d');
		if (!canvas) throw new Error('No canvas');
		const style = getComputedStyle(textarea);
		canvas.font = `${style.fontWeight} 100px ${style.fontFamily}`;
		return ['iiii', 'WWWW', 'mmmm'].map((text) => canvas.measureText(text).width);
	});
	expect(new Set(widths.map((w) => Math.round(w))).size).toBe(1);

	const downloadPromise = page.waitForEvent('download');
	await download.click();
	expect((await downloadPromise).suggestedFilename()).toBe('HersheyFuturalMono[wght].woff2');
});

test('combines fonts into one family with a unicode-range per file', async ({ page }) => {
	await page.goto('/font-futural.html');
	await page.getByRole('button', { name: 'Export WOFF2' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByText('Add characters from other Hershey fonts').click();
	const greek = dialog.getByRole('checkbox', { name: /^Greek\b/ });
	await greek.check();
	// Greek repeats the ASCII letters Futural has; it adds only its own.
	await expect(dialog.getByText(/^\+\d+$/)).toBeVisible();

	const css = dialog.locator('pre code');
	await expect(css).toContainText("src: url('HersheyGreek[wght].woff2')");
	await expect(css).toContainText('unicode-range: U+');
	const sample = dialog.getByRole('textbox', { name: /Sample text/ });
	await expect(sample).toHaveValue(/Ω|α/);

	const download = dialog.getByRole('button', { name: /^Download HersheyFutural-fonts\.zip/ });
	await expect(download).toBeEnabled();
	const downloadPromise = page.waitForEvent('download');
	await download.click();
	const file = await downloadPromise;
	expect(file.suggestedFilename()).toBe('HersheyFutural-fonts.zip');
	const bytes = fs.readFileSync(await file.path()).toString('latin1');
	for (const name of ['HersheyFutural[wght].woff2', 'HersheyGreek[wght].woff2', 'fonts.css']) {
		expect(bytes).toContain(name);
	}
});
