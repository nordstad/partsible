import { test, expect } from '@playwright/test';

const wall = {
  name: 'Synthetic doorway', profile: 'rectangle',
  width_top: 4000, width_middle: 4000, width_bottom: 4000,
  height_left: 2200, height_middle: 2200, height_right: 2200,
  cutouts: [{ kind: 'door', x: 300, y: 0, width: 900, height: 2100, label: 'Door' }],
};
const strips = Array.from({ length: 8 }, (_, index) => ({
  number: index + 1, wall_index: 0, x_start: index * 530, x_end: Math.min(4000, (index + 1) * 530),
  width: Math.min(530, 4000 - index * 530), top_height: 2200, bottom_height: 0,
}));
const plan = {
  strips, pieces: strips.map(strip => ({
    id: `piece-${strip.number}`, strip_number: strip.number, wall_index: 0,
    y_start: strip.number === 2 ? 2100 : 0, y_end: 2200,
    length: strip.number === 2 ? 100 : 2300, cut_length: strip.number === 2 ? 100 : 2300,
    phase: 0, notches: [],
  })), rolls: [], rolls_needed: 3, rolls_to_buy: 4, warnings: [],
};
const saved = {
  id: 'annotation-layout', name: 'Synthetic doorway', plan_result: plan, updated_at: '2026-11-29',
  wallpaper_data: { name: 'Synthetic paper', manufacturer: 'Review Mill', roll_width: 530, roll_length: 10050, repeat: 0 },
  room_data: { walls: [wall], corners: [], closed: false }, options_data: { start_style: 'recommended' },
};

const scenarios = [
  ['doorway', {}],
  ['window and outlet', { cutouts: [
    { kind: 'window', x: 500, y: 600, width: 1000, height: 1200, label: 'Window' },
    { kind: 'outlet', x: 2200, y: 400, width: 80, height: 80, label: 'Outlet' },
  ] }],
  ['sloped wall', { profile: 'sloped', height_middle: 1900, height_right: 1600, lower_left: 0, lower_right: 200, cutouts: [
    { kind: 'door', x: 300, y: 0, width: 900, height: 1400, label: 'Door' },
  ] }],
  ['long name', { cutouts: [{ ...wall.cutouts[0], label: `${'Door leading to the workshop with a very long description '.repeat(3)}${'W'.repeat(100)}` }] }],
  ['tiny opening', { cutouts: [{ kind: 'outlet', x: 1500, y: 1000, width: 10, height: 10, label: 'Outlet' }] }],
];

for (const dark of [false, true]) for (const [scenario, overrides] of scenarios) test(`readable annotations: ${scenario}, dark=${dark}`, async ({ page }, testInfo) => {
  const fixture = {
    ...saved, room_data: { ...saved.room_data, walls: [{ ...wall, ...overrides }] },
    plan_result: scenario === 'doorway' || scenario === 'long name' ? plan : {
      ...plan, pieces: plan.pieces.map(piece => ({ ...piece, y_start: 0, length: 2300, cut_length: 2300 })),
    },
  };
  await page.addInitScript(dark => {
    localStorage.setItem('auth_token', 'synthetic-annotation-review');
    localStorage.setItem('partsible_language', 'en-GB');
    localStorage.setItem('darkMode', String(dark));
  }, dark);
  await page.route('**/api/**', route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
    if (request.method() !== 'GET') return route.fulfill({ status: 409, json: { detail: 'Persistence blocked' } });
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic', email: 'test@example.invalid' } });
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: 'en-GB' } });
    if (path === '/api/wallpaper-projects') return route.fulfill({ json: [fixture] });
    if (path === '/api/wallpaper-projects/annotation-layout') return route.fulfill({ json: fixture });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/wallpaper/plan/annotation-layout');
  const drawing = page.locator('.wallpaper-elevation');
  await expect(drawing.getByTestId('strip-id')).toHaveCount(8);
  await page.evaluate(async () => { await document.fonts.ready; });
  const assertReadable = async (target = drawing) => {
    const collisions = await target.locator('svg').evaluate(svg => {
    const overlaps = (a, b) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1
      && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
    const text = [...svg.querySelectorAll('text')].map(node => ({ node, name: node.textContent, box: node.getBoundingClientRect() }));
    const problems = [];
    const canvas = svg.getBoundingClientRect();
    text.forEach(item => {
      if (item.box.left < canvas.left - 1 || item.box.right > canvas.right + 1 || item.box.top < canvas.top - 1 || item.box.bottom > canvas.bottom + 1) problems.push(`${item.name} is clipped by the canvas`);
    });
    for (let i = 0; i < text.length; i += 1) for (let j = i + 1; j < text.length; j += 1) {
      if (overlaps(text[i].box, text[j].box)) problems.push(`${text[i].name} overlaps ${text[j].name}`);
    }
    for (const badge of svg.querySelectorAll('.wallpaper-strip-label > rect')) {
      for (const label of text) {
        if (label.node.parentElement !== badge.parentElement && overlaps(label.box, badge.getBoundingClientRect())) problems.push(`${label.name} overlaps an opening reference badge`);
      }
    }
    const openings = [...svg.querySelectorAll('[data-testid="opening-shape"]')].map(node => node.getBBox());
    const outline = svg.querySelector('path[fill="var(--ground-2)"]');
    for (const node of svg.querySelectorAll('[data-testid="strip-id"], [data-testid="piece-id"]')) {
      if (node.parentElement.querySelector('[data-testid="strip-label-leader"]')) continue;
      const box = node.getBBox();
      if (openings.some(opening => overlaps(box, opening))) problems.push(`${node.textContent} overlaps an opening`);
      if (![[box.x, box.y], [box.x + box.width, box.y], [box.x + box.width, box.y + box.height], [box.x, box.y + box.height]]
        .every(([x, y]) => outline.isPointInFill(new DOMPoint(x, y)))) problems.push(`${node.textContent} crosses the wall outline`);
    }
    return problems;
    });
    expect(collisions).toEqual([]);
  };
  await assertReadable();
  await expect(drawing.getByTestId('opening-id')).toHaveCount(fixture.room_data.walls[0].cutouts.length);
  await expect(drawing.getByTestId('opening-details').first()).toContainText('O1');
  await page.screenshot({ path: testInfo.outputPath('doorway.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 1000 });
  await assertReadable();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/wallpaper?edit=annotation-layout');
  await expect(drawing.getByTestId('strip-id')).toHaveCount(8);
  await assertReadable();
  await page.getByRole('button', { name: 'Enlarge', exact: true }).click();
  await assertReadable(page.getByRole('dialog').locator('.wallpaper-elevation'));
  await page.keyboard.press('Escape');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  await (await download).saveAs(testInfo.outputPath('annotations.png'));
  const html = await page.evaluate(async fixture => {
    const { buildWallpaperPlanHtml } = await import('/src/utils/wallpaperPlanPrint.js');
    const { buildHtml } = await import('/src/utils/printProject.js');
    const { default: i18n } = await import('/src/i18n/index.js');
    return buildHtml({ title: fixture.name, meta: '', paper: 'a4', plans: [{
      name: fixture.name, facts: [],
      bodyHtml: buildWallpaperPlanHtml({ plan: fixture.plan_result, ...fixture.room_data, wallpaper: fixture.wallpaper_data }, i18n.t.bind(i18n)),
    }] });
  }, fixture);
  await page.setContent(html);
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: 'print' });
  await assertReadable();
  await page.pdf({ path: testInfo.outputPath('annotations.pdf'), format: 'A4', printBackground: true });
});
