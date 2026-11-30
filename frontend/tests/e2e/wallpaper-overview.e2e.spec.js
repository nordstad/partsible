import { test, expect } from '@playwright/test';

const walls = [4000, 6000, 4000, 6000].map((width, index) => ({
  name: `Wall ${String.fromCharCode(65 + index)}`, profile: 'rectangle',
  width_top: width, width_middle: width, width_bottom: width,
  height_left: 2400, height_middle: 2400, height_right: 2400, cutouts: [],
}));
const room = { walls, corners: walls.slice(1).map(() => ({ kind: 'inside' })), closed: false };
const wallpaper = { name: 'Synthetic paper', manufacturer: 'Review Mill', roll_width: 530, roll_length: 10050, repeat: 0 };
const plan = { rolls_to_buy: 11, rolls_needed: 10, strips: [], pieces: [], rolls: [] };

for (const dark of [false, true]) test(`saved room overview is readable, dark=${dark}`, async ({ page }, testInfo) => {
  await page.addInitScript(dark => {
    localStorage.setItem('auth_token', 'synthetic-overview');
    localStorage.setItem('partsible_language', 'en-GB');
    localStorage.setItem('darkMode', String(dark));
  }, dark);
  await page.route('**/api/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
    if (request.method() !== 'GET') return route.fulfill({ status: 409, json: { detail: 'Persistence blocked' } });
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic', email: 'test@example.invalid' } });
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: 'en-GB' } });
    if (path === '/api/wallpaper-projects/overview') return route.fulfill({ json: {
      id: 'overview', name: 'Synthetic room', room_data: room, wallpaper_data: wallpaper,
      plan_result: plan, updated_at: '2026-11-29',
    } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/wallpaper/plan/overview');
  const overview = page.locator('.wallpaper-room-overview');
  await expect(overview).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    const sizes = await overview.locator('svg text').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    const dimensions = await overview.getByTestId('wall-length').evaluateAll(nodes => nodes.map(node => {
      const bounds = node.getBoundingClientRect();
      return { left: bounds.left, right: bounds.right };
    }));
    expect(dimensions[1].left - dimensions[3].right).toBeGreaterThan(8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await page.screenshot({ path: testInfo.outputPath(`saved-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await overview.getByRole('button', { name: 'Show Wall D' }).last().click();
  await expect(page.locator('.wallpaper-measured-sheet').locator('..').getByRole('heading')).toHaveText('Wall D');

  // Render the actual print formatter without opening a native print dialog.
  const html = await page.evaluate(async ({ plan, room, wallpaper }) => {
    const { buildWallpaperPlanHtml } = await import('/src/utils/wallpaperPlanPrint.js');
    const { buildHtml } = await import('/src/utils/printProject.js');
    const { default: i18n } = await import('/src/i18n/index.js');
    return buildHtml({ title: 'Synthetic room', paper: 'a4', plans: [{
      name: 'Synthetic room', facts: [],
      bodyHtml: buildWallpaperPlanHtml({ plan, ...room, wallpaper }, i18n.t.bind(i18n)),
    }] });
  }, { plan, room, wallpaper });
  await page.setContent(html);
  await page.emulateMedia({ media: 'print' });
  const printed = page.locator('.wallpaper-room-overview');
  expect((await printed.boundingBox()).width).toBeGreaterThan(500);
  const printSizes = await printed.locator('svg text').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
  expect(Math.min(...printSizes)).toBeGreaterThanOrEqual(14);
  await page.screenshot({ path: testInfo.outputPath('print.png'), fullPage: true });
  await page.pdf({ path: testInfo.outputPath('room.pdf'), format: 'A4', printBackground: true });
});
