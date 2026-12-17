import { test, expect } from '@playwright/test';

for (const dark of [false, true]) test(`opening inputs remain aligned with field errors: dark=${dark}`, async ({ page }, testInfo) => {
  const writes = [];
  await page.addInitScript(dark => {
    localStorage.setItem('auth_token', 'synthetic-opening-alignment');
    localStorage.setItem('partsible_language', 'en-GB');
    localStorage.setItem('darkMode', String(dark));
  }, dark);
  await page.route('**/api/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
    if (request.method() !== 'GET') {
      writes.push(path);
      return route.fulfill({ status: 409, json: { detail: 'Persistence blocked' } });
    }
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic', email: 'test@example.invalid' } });
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: 'en-GB' } });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/wallpaper');
  await page.getByLabel('Name', { exact: true }).fill('Synthetic paper');
  await page.getByLabel('Manufacturer', { exact: true }).fill('Review Mill');
  await page.getByRole('button', { name: 'Measure the room →', exact: true }).click();
  await page.getByLabel('Wall width (mm)', { exact: true }).fill('5000');
  await page.getByLabel('Wall height (mm)', { exact: true }).fill('2200');
  await page.getByRole('radio', { name: 'Sloped', exact: true }).click();
  await page.getByLabel('Upper right (mm)', { exact: true }).fill('2400');
  await page.getByRole('button', { name: 'Add opening or obstacle', exact: true }).click();
  const fields = [
    ['From left edge (mm)', '300'], ['From lower edge (mm)', '0'],
    ['Width (mm)', '900'], ['Height (mm)', '2100'],
  ];
  const openingInputs = page.locator('.wallpaper-opening-dimensions input');
  for (const [name, value] of fields) await page.getByLabel(name, { exact: true }).fill(value);
  await page.getByLabel(fields[0][0], { exact: true }).fill('');
  await page.getByRole('button', { name: 'Create plan →', exact: true }).click();
  for (const [name, value] of fields) {
    await page.getByLabel(name, { exact: true }).fill('');
    await expect(page.getByLabel(name, { exact: true })).toHaveAttribute('aria-invalid', 'true');
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      // Measure one layout: resizing can shift the scroll position between separate boundingBox calls.
      const tops = await openingInputs.evaluateAll(inputs => inputs.map(input => input.getBoundingClientRect().top));
      expect(tops).toHaveLength(fields.length);
      if (width === 1440) expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(1);
      else {
        expect(Math.abs(tops[0] - tops[1])).toBeLessThan(1);
        expect(Math.abs(tops[2] - tops[3])).toBeLessThan(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      if (name === fields[0][0] && width !== 320) {
        await page.screenshot({ path: testInfo.outputPath(`empty-offset-${width}.png`), fullPage: true });
      }
    }
    await page.getByLabel(name, { exact: true }).fill(value);
  }
  expect(writes).toEqual([]);
});
