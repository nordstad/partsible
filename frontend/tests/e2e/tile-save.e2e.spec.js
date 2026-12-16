import { test, expect } from '@playwright/test';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const deferred = () => {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
};
const input = {
  surface_width: 2400, surface_height: 1200, cutouts: [],
  tile: { width: 300, height: 600, allow_rotation: true },
  joint: { joint_width: 3, perimeter_gap: 0 },
  bond: { pattern: 'diagonal', offset_fraction: 0.5 },
  min_edge_cut: 100, reuse_offcuts: true, waste_percent: 10, candidate_count: 5,
};
const original = {
  id: 'edit-tile', name: 'Synthetic tile plan', project_group_id: 'workshop',
  surface_data: { width: 2400, height: 1200, cutouts: [] },
  tile_data: { ...input.tile, thickness: 10, material_type: 'ceramic' },
  bond_data: { ...input.bond, ...input.joint },
  options_data: { min_edge_cut: 100, reuse_offcuts: true, waste_percent: 10, candidate_count: 5 },
  pricing: { price_per_unit: 49.5, currency: 'SEK', vat_rate: 25, prices_include_vat: true },
};
let solution;
test.beforeAll(async ({ request }) => {
  // Calculation only: all persistence below is intercepted.
  const response = await request.post(`${process.env.PLAYWRIGHT_API_URL || 'http://localhost:8002'}/api/tile-layout`, { data: input });
  expect(response.ok()).toBeTruthy();
  solution = await response.json();
});

const setup = async (page, { language = 'en-GB', dark = true, ...overrides } = {}) => {
  const state = {
    groups: [{ id: 'workshop', name: 'Synthetic workshop' }], plans: [],
    groupWrites: [], planWrites: [], unexpected: [], saved: null,
    groupsGate: null, groupGate: null, planGate: null,
    groupsError: false, groupError: false, planError: false, ...overrides,
  };
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    localStorage.setItem('auth_token', 'synthetic-tile-save');
    localStorage.setItem('partsible.lastProjectGroup', 'workshop');
  }, { language, dark });
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/\/$/, ''), method = request.method();
    if (method !== 'GET') {
      if (path === '/api/tile-layout') return route.fulfill({ json: solution });
      if (path === '/api/project-groups' && method === 'POST') {
        const body = request.postDataJSON();
        state.groupWrites.push(body);
        if (state.groupGate) await state.groupGate.promise;
        if (state.groupError) return route.fulfill({ status: 503, json: { detail: 'Synthetic project failure' } });
        return route.fulfill({ json: { id: 'created', ...body } });
      }
      if (/^\/api\/tile-projects(?:\/[^/]+)?$/.test(path) && ['POST', 'PUT'].includes(method)) {
        const body = request.postDataJSON();
        state.planWrites.push({ method, path, body });
        if (state.planGate) await state.planGate.promise;
        if (state.planError) return route.fulfill({ status: 503, json: { detail: 'Synthetic plan failure' } });
        state.saved = { ...body, id: method === 'PUT' ? 'edit-tile' : 'saved-tile' };
        return route.fulfill({ json: state.saved });
      }
      state.unexpected.push({ path, method });
      return route.fulfill({ status: 409, json: { detail: 'Unexpected persistence blocked' } });
    }
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'tile-save-test', email: 'test@example.invalid' } });
    if (path === '/api/auth/setup-status') return route.fulfill({ json: { single_user: false, needs_setup: false } });
    if (path === '/api/settings') return route.fulfill({ json: { preferred_language: language, default_currency: 'SEK', default_vat_rate: 25, default_prices_include_vat: true } });
    if (path.includes('/catalogue')) return route.fulfill({ json: { types: [], products: [], details: {} } });
    if (path === '/api/project-groups') {
      if (state.groupsGate) await state.groupsGate.promise;
      return state.groupsError ? route.fulfill({ status: 503, json: { detail: 'Synthetic list failure' } }) : route.fulfill({ json: state.groups });
    }
    if (path === '/api/tile-projects') return route.fulfill({ json: state.plans });
    if (/^\/api\/tile-projects\/[^/]+$/.test(path)) return route.fulfill({ json: state.saved });
    return route.fulfill({ json: [] });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return state;
};

const openSave = async (page, locale = en, edit = false) => {
  await page.goto(edit ? '/tile-layout?edit=edit-tile' : '/tile-layout');
  if (edit) await expect(page.locator('#tile-surface-width')).toHaveValue('2400');
  else {
    await page.getByRole('button', { name: locale.workflow.tryExample, exact: true }).click();
    await page.locator('#tile-bond-diagonal').click();
    await page.locator('#tile-tile input[type=checkbox]').check();
    await page.locator('#tile-guard .fold-head').click();
    await page.locator('#tile-min-edge').fill('100');
    await page.locator('#tile-pricing .fold-head').click();
    await page.locator('#tile-unit-price').fill('49.50');
  }
  await page.locator('.tile-readiness button[type=submit]').click();
  await page.getByRole('combobox', { name: locale.tileResultUi.selectedLayout, exact: true }).selectOption('1');
  await page.getByRole('button', { name: locale.ui.nameAndSave, exact: true }).click();
  await expect(page.locator('.board-save h1')).toHaveText(locale.workflow.saveThisPlan);
};
const checkLayout = async (page, locale, testInfo, label) => {
  const form = page.locator('.board-save');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const primary = await form.locator('.btn-order').boundingBox();
    const back = await form.getByRole('button', { name: locale.workflow.backToLayout, exact: true }).boundingBox();
    if (width <= 390) {
      expect(primary.y + primary.height).toBeLessThanOrEqual(back.y);
      expect(primary.width).toBeCloseTo((await form.boundingBox()).width);
    } else expect(primary.width).toBe(224);
    if ([1440, 320].includes(width)) {
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
      await page.screenshot({ path: testInfo.outputPath(`${label}-${width}.png`), fullPage: true, animations: 'disabled' });
    }
  }
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`tile save parity: ${language}, dark=${dark}`, async ({ page }, testInfo) => {
      const state = await setup(page, { language, dark, groupGate: deferred(), planGate: deferred(), planError: true });
      await openSave(page, locale);
      const form = page.locator('.board-save'), name = page.locator('#tile-plan-name');
      await expect(form.locator('.sec-card-status')).toHaveText(locale.boardSaveUi.enterName);
      await expect(name).toHaveAttribute('aria-required', 'true');
      await expect(name).not.toHaveAttribute('placeholder');
      for (const value of ['', '   ']) {
        await name.fill(value);
        await form.locator('[type=submit]').click();
        await expect(name).toBeFocused();
        await expect(name).toHaveAttribute('aria-invalid', 'true');
        expect(state.planWrites).toHaveLength(0);
        expect(state.groupWrites).toHaveLength(0);
      }
      await name.fill('Synthetic tile plan');
      await expect(form.locator('.sec-card-status')).toHaveText(locale.boardSaveUi.ready);
      await page.locator('#plan-project').selectOption('__new__');
      const optional = form.getByRole('textbox', { name: `${locale.ui.newProjectName} ${locale.formUi.optionalMark}`, exact: true });
      await optional.fill('   ');
      await expect(form).toContainText(locale.documentUi.projectNameFallback.replace('{{name}}', 'Synthetic tile plan'));
      await checkLayout(page, locale, testInfo, 'new-project');
      await optional.press('Enter');
      await expect(form.locator('fieldset')).toHaveAttribute('aria-busy', 'true');
      await expect(name).toBeDisabled();
      await expect(optional).toBeDisabled();
      await expect(page.locator('#plan-project')).toBeDisabled();
      await expect(form.getByRole('button', { name: locale.workflow.backToLayout, exact: true })).toBeDisabled();
      await expect(page.locator('.plan-step-btn:enabled')).toHaveCount(0);
      await expect(form.locator('.board-save-pending')).toHaveText(locale.boardSaveUi.pending);
      await form.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
      expect(state.groupWrites).toEqual([{ name: 'Synthetic tile plan' }]);
      state.groupGate.release();
      await expect.poll(() => state.planWrites.length).toBe(1);
      await form.evaluate(el => el.requestSubmit());
      expect(state.planWrites).toHaveLength(1);
      state.planGate.release();
      await expect(form.locator('.board-save-error h2')).toBeFocused();
      await expect(form.locator('.board-save-error h2')).toHaveText(locale.boardSaveUi.saveFailed);
      await expect(name).toHaveValue('Synthetic tile plan');
      await expect(page.locator('#plan-project')).toHaveValue('created');
      state.planError = false;
      await form.getByRole('button', { name: locale.boardSaveUi.retrySave, exact: true }).click();
      await expect(form.locator('h1')).toHaveText(locale.boardSaveUi.savedTitle);
      await expect(form.locator('h1')).toBeFocused();
      await expect(form.locator('[role=status]')).toHaveText(locale.workflow.planSaved);
      await expect(form.locator('.saved-mark')).toContainText('Synthetic tile plan');
      await expect(form.locator('.saved-mark button')).toHaveCount(0);
      await expect(form.locator('.board-save-links a')).toHaveCount(2);
      await expect(form.getByRole('link', { name: locale.projectUi.openPlan, exact: true })).toHaveAttribute('href', '/tile-layout/plan/saved-tile');
      expect(state.groupWrites).toHaveLength(1);
      expect(state.planWrites).toHaveLength(2);
      expect(state.planWrites[1].body).toMatchObject({
        name: 'Synthetic tile plan', project_group_id: 'created',
        surface_data: original.surface_data, tile_data: original.tile_data,
        bond_data: original.bond_data, options_data: original.options_data, pricing: original.pricing,
      });
      // Preserve the selected geometry/templates and the already-localized image on retry.
      const { visualization, ...candidate } = solution.candidates[1];
      expect(state.planWrites[1].body.layout_result).toEqual(expect.objectContaining(candidate));
      expect(state.planWrites[1].body.layout_result.visualization).toBe(state.planWrites[0].body.layout_result.visualization);
      await checkLayout(page, locale, testInfo, 'completed');
      expect(state.unexpected).toEqual([]);
    });
  }
}

test('tile project-list recovery retains the name and existing destination', async ({ page }) => {
  const state = await setup(page, { groupsGate: deferred(), groupsError: true });
  await openSave(page);
  const form = page.locator('.board-save');
  await page.locator('#tile-plan-name').fill('Synthetic retained name');
  await expect(form).toContainText(en.boardSaveUi.projectsLoading);
  await expect(form.locator('[type=submit]')).toBeDisabled();
  await expect(form.getByRole('textbox')).toHaveCount(1);
  await form.evaluate(el => el.requestSubmit());
  state.groupsGate.release();
  await expect(form).toContainText(en.boardSaveUi.projectsLoadFailed);
  state.groupsError = false;
  await form.getByRole('button', { name: en.boardSaveUi.retryProjects }).click();
  await expect(page.locator('#plan-project')).toBeFocused();
  await expect(page.locator('#tile-plan-name')).toHaveValue('Synthetic retained name');
  await form.locator('[type=submit]').click();
  await expect(form.locator('h1')).toHaveText(en.boardSaveUi.savedTitle);
  expect(state.groupWrites).toHaveLength(0);
  expect(state.planWrites).toHaveLength(1);
  expect(state.planWrites[0].body.project_group_id).toBe('workshop');
  expect(state.unexpected).toEqual([]);
});

test('tile project-create failure preserves the first-project default and supports retry', async ({ page }) => {
  const state = await setup(page, { groups: [], groupError: true });
  await openSave(page);
  const form = page.locator('.board-save');
  await expect(form.getByRole('textbox', { name: 'New project name (optional)' })).toHaveValue('My plans');
  await page.locator('#tile-plan-name').fill('Synthetic tile plan');
  await form.locator('[type=submit]').click();
  await expect(form.locator('.board-save-error h2')).toHaveText(en.boardSaveUi.projectFailed);
  await expect(form.locator('.board-save-error h2')).toBeFocused();
  expect(state.planWrites).toHaveLength(0);
  state.groupError = false;
  await form.getByRole('button', { name: en.boardSaveUi.retrySave }).click();
  await expect(form.locator('h1')).toHaveText(en.boardSaveUi.savedTitle);
  expect(state.groupWrites).toEqual([{ name: 'My plans' }, { name: 'My plans' }]);
  expect(state.planWrites).toHaveLength(1);
});

test('tile update confirmation preserves the loaded inputs and saved ID', async ({ page }) => {
  const state = await setup(page, { plans: [original] });
  await openSave(page, en, true);
  const form = page.locator('.board-save'), submit = form.getByRole('button', { name: en.workflow.updatePlan, exact: true });
  await submit.click();
  await expect(page.getByRole('alertdialog')).toContainText(original.name);
  await page.keyboard.press('Escape');
  await expect(submit).toBeFocused();
  expect(state.planWrites).toHaveLength(0);
  await submit.click();
  await page.getByRole('alertdialog').getByRole('button', { name: en.ui.updateExistingPlan, exact: true }).click();
  await expect(form.locator('h1')).toBeFocused();
  expect(state.groupWrites).toHaveLength(0);
  expect(state.planWrites).toHaveLength(1);
  expect(state.planWrites[0]).toMatchObject({
    method: 'PUT', path: '/api/tile-projects/edit-tile',
    body: { surface_data: original.surface_data, tile_data: original.tile_data, bond_data: original.bond_data, options_data: original.options_data, pricing: original.pricing },
  });
  await expect(form.locator('a.btn-order')).toHaveAttribute('href', '/tile-layout/plan/edit-tile');
});

test('leaving tile save during project creation prevents an unsent plan write', async ({ page }) => {
  const state = await setup(page, { groups: [], groupGate: deferred() });
  await openSave(page);
  await page.locator('#tile-plan-name').fill('Synthetic tile plan');
  await page.locator('.board-save [type=submit]').click();
  await expect.poll(() => state.groupWrites.length).toBe(1);
  await page.locator('.app-wordmark').click();
  await expect(page.locator('.hp-h1')).toBeVisible();
  state.groupGate.release();
  await page.getByRole('link', { name: /Tile layout/ }).first().click();
  await expect(page.locator('#tile-surface-width')).toBeVisible();
  expect(state.planWrites).toHaveLength(0);
});
