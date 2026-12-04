import { expect, test } from '@playwright/test';

test('the weight slider stays in place over its whole range', async ({ page }) => {
	await page.goto('/font-futural.html');
	const slider = page.getByRole('slider', { name: 'Font weight' });
	await expect(slider).toBeVisible();

	const min = Number(await slider.getAttribute('min'));
	const max = Number(await slider.getAttribute('max'));
	const step = Number(await slider.getAttribute('step'));
	// The value label sits in the same <label> as the slider.
	const label = page.locator('label', { has: slider }).locator('output');

	const first = await slider.boundingBox();
	expect(first).not.toBeNull();
	const moved: string[] = [];
	for (let weight = min; weight <= max; weight += step) {
		// Set the value the way dragging does: through the native setter, then an input event,
		// which is what React's onChange listens to.
		await slider.evaluate((input: HTMLInputElement, value) => {
			const setter = Object.getOwnPropertyDescriptor(
				HTMLInputElement.prototype,
				'value',
			)?.set;
			setter?.call(input, String(value));
			input.dispatchEvent(new Event('input', { bubbles: true }));
		}, weight);
		await expect(label).toContainText(String(weight));
		const box = await slider.boundingBox();
		if (box?.x !== first?.x || box?.y !== first?.y || box?.width !== first?.width) {
			moved.push(`${weight}: x=${box?.x} y=${box?.y} width=${box?.width}`);
		}
	}
	expect(moved, `slider moved from x=${first?.x} y=${first?.y} width=${first?.width}`).toEqual(
		[],
	);
});
