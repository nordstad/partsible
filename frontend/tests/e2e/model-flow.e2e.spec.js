import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

test.describe.configure({ mode: 'serial' });
const calculationCache = new Map();
const model = {
  boards: [
    { name: 'Long rails', length: 1200, width: 95, thickness: 45, quantity: 4, cad_id: 'rail-cad', assembly_path: 'Workshop/Frame' },
    { name: 'Shelf sides', length: 800, width: 95, thickness: 45, quantity: 4 },
    { name: 'Short rails', length: 450, width: 95, thickness: 45, quantity: 6 },
    { name: 'Braces', length: 600, width: 70, thickness: 45, quantity: 2 },
  ],
  sheets: [
    { name: 'Shelf back A', length: 800, width: 400, thickness: 18, quantity: 1, cad_id: 'back-a', assembly_path: 'Workshop/Shelves' },
    { name: 'Shelf back B', length: 800, width: 400, thickness: 18, quantity: 1, cad_id: 'back-b' },
    { name: 'Shelf side', length: 400, width: 300, thickness: 18, quantity: 4 },
    { name: 'Shelf bottom', length: 780, width: 280, thickness: 18, quantity: 2 },
  ],
};

// Only the two explicitly read-only calculation routes may reach the backend.
// Every saved-data read, auth call and write is intercepted before navigation.
for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) test(`${language} dark=${dark}: complete model journey`, async ({ page }, testInfo) => {
    const writes = [], calculations = [], unexpected = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ language, dark }) => {
      localStorage.setItem('partsible_language', language);
      localStorage.setItem('darkMode', String(dark));
      localStorage.setItem('auth_token', 'synthetic-model-review');
    }, { language, dark });
    await page.route('**/api/**', async route => {
      const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, '');
      if (request.method() === 'POST' && path === '/api/step-cutlist') return route.fulfill({ json: model });
      if (request.method() === 'POST' && ['/api/cutting-plans', '/api/sheet-optimization'].includes(path)) {
        const input = request.postDataJSON(), key = `${path}:${JSON.stringify(input)}`;
        if (!calculationCache.has(key)) {
          const response = await route.fetch();
          expect(response.ok(), await response.text()).toBe(true);
          calculationCache.set(key, await response.json());
        }
        calculations.push({ path, input, result: calculationCache.get(key) });
        return route.fulfill({ json: calculationCache.get(key) });
      }
      if (request.method() !== 'GET') {
        if (request.method() === 'POST' && ['/api/projects', '/api/sheet-projects', '/api/project-groups'].includes(path)) {
          const body = request.postDataJSON();
          writes.push({ path, body });
          return route.fulfill({ json: { ...body, id: `synthetic-${writes.length}` } });
        }
        unexpected.push({ path, method: request.method() });
        return route.fulfill({ status: 409, json: { detail: 'Persistence blocked' } });
      }
      if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
      if (path === '/api/auth/me') return route.fulfill({ json: { id: 'synthetic-user', email: 'review@example.invalid' } });
      if (path === '/api/settings') return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true } });
      if (path === '/api/project-groups') return route.fulfill({ json: [{ id: 'existing', name: 'Existing workshop' }] });
      if (path === '/api/catalogue') return route.fulfill({ status: 503, json: { detail: 'Synthetic catalogue unavailable' } });
      return route.fulfill({ json: [] });
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/model-cutlist');
    const inspect = async state => {
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${state} ${language} ${width}`).toBe(false);
        if (state === 'import' || state === 'cutlists') {
          const workspace = await page.locator('.step-view').boundingBox();
          const rail = await page.locator('.plan-steps').boundingBox();
          expect(workspace.width, `${state} uses the shared workspace at ${width}px`).toBeCloseTo(rail.width, 0);
          expect(workspace.x).toBeCloseTo(rail.x, 0);
        }
        const ids = await page.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id));
        expect(ids.length).toBe(new Set(ids).size);
        if (language === 'en-GB' && [1440, 390].includes(width)) {
          await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
          await page.screenshot({ path: testInfo.outputPath(`${state}-${width}.png`), fullPage: true, animations: 'disabled' });
        }
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    };
    await inspect('import');
    await page.locator('input[type=file]').setInputFiles({ name: 'Synthetic workshop.step', mimeType: 'application/step', buffer: Buffer.from('synthetic model response') });
    await page.getByRole('button', { name: locale.workflow.readModel, exact: true }).click();
    await expect(page.locator('.model-settings-grid > section')).toHaveCount(3);
    await expect(page.getByRole('region', { name: locale.modelUi.partsPreviewTitle, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: locale.modelUi.hidePartsPreview, exact: true })).toHaveAttribute('aria-expanded', 'true');
    await inspect('cutlists');
    const first = page.locator('.model-settings-grid > section').first();
    await first.getByRole('button', { name: locale.modelUi.showLengths, exact: true }).click();
    await expect(first.getByText(/rail-cad/)).toBeVisible();
    await first.getByRole('button', { name: locale.modelUi.hideLengths, exact: true }).click();
    const rotation = page.getByRole('checkbox', { name: locale.modelFlow.rotation });
    await expect(rotation).toBeChecked();
    await page.getByRole('button', { name: locale.modelFlow.calculate, exact: true }).click();
    await expect(page.getByRole('button', { name: locale.modelFlow.nameAndSave, exact: true })).toBeEnabled();
    expect(writes).toEqual([]);
    expect(calculations).toHaveLength(3);
    await inspect('board-result');
    const enlarge = page.getByRole('button', { name: locale.ui.enlargeBoardDiagram, exact: true });
    await enlarge.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(enlarge).toBeFocused();
    const png = page.waitForEvent('download');
    await page.getByRole('button', { name: locale.projectUi.downloadPng, exact: true }).click();
    const download = await png;
    expect(download.suggestedFilename()).toMatch(/\.png$/);
    await download.saveAs(testInfo.outputPath('board.png'));
    await page.locator('.model-plan-picker button').last().click();
    await expect(page.getByRole('cell', { name: 'Shelf back A', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Shelf back B', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: /S-P1.*back-a/ })).toBeVisible();
    await inspect('sheet-result');
    const sheetPng = page.waitForEvent('download');
    await page.getByRole('button', { name: locale.sheetResultUi.downloadPng, exact: true }).click();
    await (await sheetPng).saveAs(testInfo.outputPath('sheets.png'));
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        const frame = document.querySelector('iframe');
        if (frame) frame.contentWindow.print = () => { window.__modelPrint = frame.contentDocument.documentElement.outerHTML; };
      });
      observer.observe(document.body, { childList: true });
    });
    await page.getByRole('button', { name: locale.modelFlow.printAll, exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__modelPrint || '')).toContain('rail-cad');
    expect(await page.evaluate(() => window.__modelPrint)).toContain('back-b');
    await page.getByRole('button', { name: locale.modelFlow.nameAndSave, exact: true }).click();
    await expect(page.getByRole('button', { name: locale.modelFlow.savePlans, exact: true })).toBeEnabled();
    await inspect('save');
    expect(writes).toEqual([]);
    await page.getByRole('button', { name: locale.modelFlow.savePlans, exact: true }).click();
    await expect(page.getByRole('heading', { name: locale.modelUi.cutlistsSaved, exact: true })).toBeFocused();
    expect(writes.filter(write => write.path === '/api/project-groups')).toHaveLength(1);
    expect(writes.filter(write => write.path === '/api/projects')).toHaveLength(2);
    const sheetSave = writes.find(write => write.path === '/api/sheet-projects').body;
    expect(sheetSave.parts_data.map(part => part.name)).toEqual(['Shelf back A', 'Shelf back B', 'Shelf side', 'Shelf bottom']);
    expect(sheetSave.parts_data[0].source.cad_id).toBe('back-a');
    expect(sheetSave.material_type).toBe('');
    expect(sheetSave.allow_rotation).toBe(true);
    for (const [index, { path, body }] of writes.entries()) {
      if (path === '/api/project-groups') continue;
      const planner = path === '/api/projects' ? 'cutting' : 'sheet-cutting';
      await expect(page.getByRole('link', { name: body.name, exact: true })).toHaveAttribute('href', `/${planner}/plan/synthetic-${index + 1}`);
    }
    await inspect('saved');
    expect(unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}
