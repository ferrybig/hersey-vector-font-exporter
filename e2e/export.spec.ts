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
