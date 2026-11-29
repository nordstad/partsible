import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const appearance = locator => locator.evaluate(element => {
  const style = getComputedStyle(element), marker = getComputedStyle(element, '::before');
  return {
    font: style.font, color: style.color, background: style.backgroundColor,
    border: style.border, radius: style.borderRadius, padding: style.padding,
    gap: style.gap, marker: marker.content,
  };
});

for (const language of ['en-GB', 'sv-SE', 'nb-NO']) {
  for (const dark of [false, true]) {
    for (const width of [1440, 320]) {
      test(`Board status parity ${language} dark=${dark} ${width}`, async ({ page }, testInfo) => {
        const writes = [];
        await page.addInitScript(({ language, dark }) => {
          localStorage.setItem('partsible_language', language);
          localStorage.setItem('darkMode', String(dark));
        }, { language, dark });
        await page.route('**/api/**', route => {
          const request = route.request(), path = new URL(request.url()).pathname;
          if (request.method() !== 'GET') { writes.push(path); return route.abort(); }
          if (path.endsWith('/auth/setup-status')) return route.fulfill({ json: { single_user: true, needs_setup: false } });
          if (path.endsWith('/auth/me')) return route.fulfill({ json: { id: 'synthetic-status', email: 'test@example.invalid' } });
          if (path.includes('/settings')) return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK' } });
          if (path.includes('/catalogue')) return route.fulfill({ status: 503, json: {} });
          return route.fulfill({ json: [] });
        });
        await page.setViewportSize({ width, height: 1000 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/cutting');
        const boardMissing = page.locator('#board-parts .sec-card-status');
        const boardCount = page.locator('#board-stock .sec-card-status');
        await expect(boardCount).toHaveClass(/is-neutral/);
        const missing = await appearance(boardMissing), neutral = await appearance(boardCount);
        expect(missing.radius).toBe('6px');
        expect(missing.padding).toBe('6px 10px');
        await page.locator('#board-thickness').fill('45');
        await page.locator('#board-width').fill('95');
        await expect(page.locator('#board-material .sec-card-status')).toHaveClass(/is-done/);
        const complete = await appearance(page.locator('#board-material .sec-card-status'));

        await page.goto('/sheet-cutting');
        const sheetCount = page.locator('#sheet-stock .sec-card-status');
        const sheetParts = page.locator('#sheet-parts .sec-card-status');
        await expect(sheetCount).toHaveClass(/is-neutral/);
        const locale = { 'en-GB': en, 'sv-SE': sv, 'nb-NO': nb }[language];
        await expect(sheetCount).toHaveText(locale.sheetStock.formatCount_one.replace('{{count}}', '1'));
        await page.getByRole('button', { name: locale.sheetStock.addSize, exact: true }).click();
        await page.locator('#sheet-width-sheet_2').fill('1000');
        await page.locator('#sheet-height-sheet_2').fill('1200');
        await expect(sheetCount).toHaveText(locale.sheetStock.formatCount_other.replace('{{count}}', '2'));
        expect(await appearance(sheetCount)).toEqual(neutral);
        expect(await appearance(sheetParts)).toEqual(missing);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: testInfo.outputPath('sheet-statuses.png'), fullPage: true, animations: 'disabled' });
        await page.locator('.sheet-part-dimension').nth(0).fill('100');
        await page.locator('.sheet-part-dimension').nth(1).fill('200');
        await page.locator('#sheet-parts input[type=number]').nth(2).fill('1');
        await expect(sheetParts).toHaveClass(/is-done/);
        expect(await appearance(sheetParts)).toEqual(complete);
        await page.locator('#sheet-width-sheet_1').fill('');
        await expect(sheetCount).not.toHaveClass(/is-neutral/);
        expect(await appearance(sheetCount)).toEqual(missing);

        await page.goto('/tile-layout');
        const tileStatus = page.locator('#tile-surface .sec-card-status');
        await expect(tileStatus).not.toHaveClass(/is-done/);
        expect(await appearance(tileStatus)).toEqual(missing);
        await page.locator('.tile-example-action .btn-text').click();
        await expect(tileStatus).toHaveClass(/is-done/);
        expect(await appearance(tileStatus)).toEqual(complete);
        await page.locator('#tile-surface-width').fill('');
        expect(await appearance(tileStatus)).toEqual(missing);
        await page.locator('#tile-surface-width').fill('1.5');
        await expect(tileStatus).toHaveClass(/is-error/);
        const error = await appearance(tileStatus);
        expect(error.color).not.toBe(missing.color);
        expect(error.border).toContain(error.color);
        for (const status of [tileStatus]) {
          const box = await status.boundingBox();
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          expect(await status.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(writes).toEqual([]);
      });
    }
  }
}
