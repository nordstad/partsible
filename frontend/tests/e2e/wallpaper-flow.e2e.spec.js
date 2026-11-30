import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

// Equivalent translated fixtures share read-only solver results so this suite
// does not exhaust the application's calculation rate limit.
const calculationCache = new Map();

// Synthetic inputs only. Calculations are read-only; every saved-data read and
// persistence request is intercepted, including unexpected requests.
for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) test(`${language} dark=${dark}: input, drawings, Review and Save`, async ({ page }, testInfo) => {
    const writes = [], unexpected = [], errors = [], calculations = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ language, dark }) => {
      localStorage.setItem('partsible_language', language);
      localStorage.setItem('darkMode', String(dark));
      localStorage.setItem('auth_token', 'synthetic-wallpaper-flow');
    }, { language, dark });
    await page.route('**/api/**', async route => {
      const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
      if (request.method() === 'POST' && path === '/api/wallpaper-plans') {
        const input = request.postDataJSON();
        const key = JSON.stringify({ ...input, room: { ...input.room, walls: input.room.walls.map(wall => ({ ...wall, name: 'Synthetic wall' })) } });
        if (!calculationCache.has(key)) {
          const response = await route.fetch();
          expect(response.ok()).toBeTruthy();
          calculationCache.set(key, await response.json());
        }
        const result = calculationCache.get(key);
        calculations.push({ input, result });
        return route.fulfill({ json: result });
      }
      if (request.method() !== 'GET') {
        if (request.method() === 'POST' && ['/api/wallpaper-projects', '/api/wallpapers'].includes(path)) {
          writes.push({ path, body: request.postDataJSON() });
          return route.fulfill({ json: { ...request.postDataJSON(), id: 'synthetic-saved' } });
        }
        unexpected.push(path);
        return route.fulfill({ status: 409, json: { detail: 'Persistence blocked' } });
      }
      if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic-user', email: 'test@example.invalid' } });
      if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
      if (path === '/api/settings') return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true } });
      if (path === '/api/project-groups') return route.fulfill({ json: [{ id: 'synthetic-group', name: 'Synthetic project' }] });
      return route.fulfill({ json: [] });
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/wallpaper');
    await page.locator('#wallpaper-name').fill('Synthetic Fern');
    await page.locator('#wallpaper-manufacturer').fill('Review Mill');
    await page.getByRole('button', { name: new RegExp(`^${locale.wallpaperFlow.rollPrice}`) }).click();
    await page.locator('#wallpaper-price').fill('100.25');
    await page.setViewportSize({ width: 1440, height: 1000 });
    const measurementTops = await page.locator('#wallpaper-roll-width, #wallpaper-roll-length, #wallpaper-spare-margin')
      .evaluateAll(inputs => inputs.map(input => input.getBoundingClientRect().top));
    expect(Math.max(...measurementTops) - Math.min(...measurementTops)).toBeLessThan(1);
    const inspect = async label => {
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(node => {
          const bounds = node.getBoundingClientRect();
          return bounds.right > innerWidth;
        }).slice(0, 12).map(node => ({ tag: node.tagName, class: node.className?.baseVal ?? node.className, right: node.getBoundingClientRect().right })));
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${label} at ${width}: ${JSON.stringify(overflow)}`).toBe(false);
        if (language === 'en-GB' && [1440, 390].includes(width)) {
          await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
          await page.screenshot({ path: testInfo.outputPath(`${label}-${width}.png`), fullPage: true, animations: 'disabled' });
        }
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    };
    await inspect('wallpaper');
    await page.getByRole('button', { name: `${locale.wallpaperUi.measureRoom} →`, exact: true }).click();
    await expect(page.locator('#wall-card-0')).toBeVisible();
    await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
    await inspect('room');
    await page.getByRole('button', { name: `${locale.wallpaperUi.createPlan} →`, exact: true }).click();
    await expect(page.getByRole('heading', { name: locale.wallpaperUi.planTitle, exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: locale.workflow.whatToBuy, exact: true })).toBeVisible();
    await expect(page.locator('.wallpaper-strategy').getByRole('radio')).toHaveCount(4);
    expect((await page.locator('.wallpaper-strategy').boundingBox()).y).toBeLessThan((await page.locator('.wallpaper-live-drawing').boundingBox()).y);
    await inspect('result');
    const enlarge = page.getByRole('button', { name: locale.boardResultUi.enlarge, exact: true });
    await enlarge.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await page.evaluate(() => {
      const ids = [...document.querySelectorAll('svg [id]')].map(node => node.id);
      return ids.length === new Set(ids).size;
    })).toBe(true);
    await page.keyboard.press('Escape');
    await expect(enlarge).toBeFocused();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: locale.projectUi.downloadPng }).click();
    const png = await download;
    expect(png.suggestedFilename()).toMatch(/\.png$/);
    await png.saveAs(testInfo.outputPath('wall.png'));
    const advanced = page.getByRole('button', { name: new RegExp(`^${locale.wallpaperFlow.compareStarts}`) });
    await advanced.click();
    await page.locator('.wall-picker [role=radio]').nth(1).click();
    for (const style of ['full_left', 'full_right']) {
      const radio = page.locator('.wallpaper-strategy').getByRole('radio', { name: new RegExp(`^${locale.wallpaperStrategy[style === 'full_left' ? 'left' : 'right']}`) });
      await radio.click();
      await expect(radio).toBeChecked();
      await expect(page.locator('.wallpaper-strategy')).toHaveAttribute('aria-busy', 'false');
      await expect(radio).toBeFocused();
      await expect(page.locator('.wall-picker [role=radio]').nth(1)).toHaveAttribute('aria-checked', 'true');
      await expect(advanced).toHaveAttribute('aria-expanded', 'true');
      const current = calculations.at(-1);
      expect(current.input.start_style).toBe(style);
      expect(current.result.start.style).toBe(style);
      const strips = current.result.strips.filter(strip => strip.wall_index === 0);
      if (style === 'full_left') expect(strips[0].width).toBe(530);
      else expect(strips.at(-1).width + strips.at(-1).return_overlap).toBe(530);
    }
    await expect(page.locator('.wallpaper-starts-table')).toBeVisible();
    await inspect('strategies-expanded');
    await page.getByRole('button', { name: `${locale.wallpaperUi.prepareCutSheets} →`, exact: true }).click();
    await expect(page.locator('.wallpaper-review-live')).toBeVisible();
    await inspect('review');
    await page.getByRole('button', { name: `${locale.ui.nameAndSave} →`, exact: true }).click();
    await page.getByLabel(locale.workflow.planName, { exact: true }).fill('Synthetic room');
    await inspect('save');
    await page.getByRole('button', { name: locale.workflow.savePlan, exact: false }).click();
    await expect(page.getByRole('heading', { name: locale.boardSaveUi.savedTitle })).toBeVisible();
    await expect(page.getByRole('link', { name: locale.projectUi.openPlan })).toHaveAttribute('href', '/wallpaper/plan/synthetic-saved');
    expect(writes.filter(write => write.path === '/api/wallpaper-projects')).toHaveLength(1);
    expect(writes.find(write => write.path === '/api/wallpaper-projects').body.options_data.start_style).toBe('full_right');
    expect(unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}
