import { test, expect } from '@playwright/test';

const wall = {
  name: 'Synthetic wall', profile: 'rectangle', width_top: 5000, width_middle: 5000, width_bottom: 5000,
  height_left: 2200, height_middle: 2200, height_right: 2200, cutouts: [],
};
const strips = Array.from({ length: 10 }, (_, index) => ({
  number: index + 1, wall_index: 0, x_start: index * 530, x_end: Math.min(5000, (index + 1) * 530),
  width: Math.min(530, 5000 - index * 530), top_height: 2200, bottom_height: 0,
}));
const plan = {
  strips, pieces: strips.map(strip => ({
    id: `piece-${strip.number}`, strip_number: strip.number, wall_index: 0, y_start: 0, y_end: 2200,
    length: 2300, cut_length: 2300, phase: 0, notches: [],
  })), rolls: [], rolls_needed: 3, rolls_to_buy: 4, warnings: [],
};
const saved = {
  id: 'strip-labels', name: 'Synthetic strip labels', plan_result: plan, updated_at: '2026-11-29',
  wallpaper_data: { name: 'Synthetic paper', manufacturer: 'Review Mill', roll_width: 530, roll_length: 10050, repeat: 0 },
  room_data: { walls: [wall], corners: [], closed: false }, options_data: { start_style: 'recommended' },
};

for (const dark of [false, true]) test(`strip IDs remain spatially identifiable on screen, PNG and print: dark=${dark}`, async ({ page }, testInfo) => {
  const writes = [];
  await page.addInitScript(dark => {
    localStorage.setItem('auth_token', 'synthetic-label-review');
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
    if (path === '/api/wallpaper-projects') return route.fulfill({ json: [saved] });
    if (path === '/api/wallpaper-projects/strip-labels') return route.fulfill({ json: saved });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/wallpaper?edit=strip-labels');
  const drawing = page.locator('.wallpaper-live-elevation');
  await expect(drawing.getByTestId('strip-id')).toHaveText(strips.map(strip => `S${strip.number}`));
  await expect(drawing.getByTestId('strip-label-leader')).toHaveCount(1);
  const diagramS7 = drawing.getByRole('button', { name: 'Highlight S7', exact: true });
  const keyS7 = drawing.locator('.wallpaper-strip-key-item').filter({ hasText: /^S7Finished/ });
  await keyS7.click();
  await expect(diagramS7).toHaveAttribute('aria-pressed', 'true');
  // Selecting scrolls the diagram into view; clear any strip now under the
  // stationary pointer before asserting persistent selection rather than hover.
  await page.mouse.move(0, 0);
  await expect(diagramS7).toHaveClass(/is-highlighted/);
  await diagramS7.focus();
  await page.keyboard.press('Enter');
  await expect(keyS7).toHaveAttribute('aria-pressed', 'false');
  await keyS7.click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  await page.screenshot({ path: testInfo.outputPath('diagram-desktop.png'), fullPage: true });
  await keyS7.click();
  await page.getByRole('button', { name: 'Enlarge', exact: true }).click();
  await expect(page.getByRole('dialog').getByTestId('strip-id')).toHaveCount(10);
  await page.keyboard.press('Escape');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  await (await download).saveAs(testInfo.outputPath('labelled-wall.png'));
  await page.setViewportSize({ width: 390, height: 1000 });
  const scroller = drawing.locator('.wallpaper-elevation-scroll');
  await scroller.scrollIntoViewIfNeeded();
  expect(await scroller.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await scroller.evaluate(node => { node.scrollLeft = node.scrollWidth; });
  await expect(drawing.locator('[data-testid="strip-id"][data-strip="10"]')).toBeInViewport();
  await drawing.locator('.wallpaper-strip-key-item').first().click();
  await expect(drawing.locator('[data-testid="strip-id"][data-strip="1"]')).toBeInViewport();
  await drawing.locator('.wallpaper-strip-key-item').last().click();
  await expect(drawing.locator('[data-testid="strip-id"][data-strip="10"]')).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('diagram-mobile.png'), fullPage: true });
  const html = await page.evaluate(async saved => {
    const { buildWallpaperPlanHtml } = await import('/src/utils/wallpaperPlanPrint.js');
    const { buildHtml } = await import('/src/utils/printProject.js');
    const { default: i18n } = await import('/src/i18n/index.js');
    return buildHtml({ title: saved.name, meta: '', paper: 'a4', plans: [{
      name: saved.name, facts: [],
      bodyHtml: buildWallpaperPlanHtml({ plan: saved.plan_result, ...saved.room_data, wallpaper: saved.wallpaper_data }, i18n.t.bind(i18n)),
    }] });
  }, saved);
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.setContent(html);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('strip-id')).toHaveCount(10);
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('print.png'), fullPage: true });
  await page.pdf({ path: testInfo.outputPath('labelled-wall.pdf'), format: 'A4', printBackground: true });
  expect(writes).toEqual([]);
});
