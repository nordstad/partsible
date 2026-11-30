import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import en from '../../src/i18n/locales/en-GB.js';
import sv from '../../src/i18n/locales/sv-SE.js';
import nb from '../../src/i18n/locales/nb-NO.js';

const fixture = JSON.parse(readFileSync(new URL('./board-result.fixture.json', import.meta.url), 'utf8'));
const deferred = () => {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
};

const setup = async (page, { language = 'en-GB', dark = true, ...overrides } = {}) => {
  const state = {
    groups: [{ id: 'shelves', name: 'Bokhylla till arbetsrummet' }],
    plans: [], calculations: [], groupWrites: [], planWrites: [], unexpected: [],
    groupGate: null, planGate: null, groupsGate: null,
    groupError: false, planError: false, groupsError: false,
    saved: null, ...overrides,
  };
  await page.addInitScript(({ language, dark }) => {
    localStorage.setItem('partsible_language', language);
    localStorage.setItem('darkMode', String(dark));
    localStorage.setItem('auth_token', 'save-test');
  }, { language, dark });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url()).pathname.replace(/\/$/, '');
    const method = request.method();
    if (method !== 'GET') {
      if (url.endsWith('/settings')) return route.fulfill({ json: {} });
      if (url.endsWith('/cutting-plans')) {
        state.calculations.push(request.postDataJSON());
        return route.fulfill({ json: { ...fixture, cost_analysis: null } });
      }
      if (url.endsWith('/project-groups')) {
        const body = request.postDataJSON();
        state.groupWrites.push(body);
        if (state.groupGate) await state.groupGate.promise;
        if (state.groupError) return route.fulfill({ status: 503, json: { detail: 'Synthetic project failure' } });
        const group = { id: 'created', ...body };
        state.groups.push(group);
        return route.fulfill({ json: group });
      }
      if (/\/projects(?:\/[^/]+)?$/.test(url)) {
        const body = request.postDataJSON();
        state.planWrites.push({ method, url, body });
        if (state.planGate) await state.planGate.promise;
        if (state.planError) return route.fulfill({ status: 503, json: { detail: 'Synthetic plan failure' } });
        state.saved = { id: method === 'PUT' ? 'edit-plan' : 'saved-plan', updated_at: '2026-11-28T12:00:00Z', ...body };
        return route.fulfill({ json: state.saved });
      }
      state.unexpected.push({ url, method });
      return route.fulfill({ status: 503, json: {} });
    }
    if (url.endsWith('/auth/setup-status')) return route.fulfill({ json: { needs_setup: false, single_user: false } });
    if (url.endsWith('/auth/me')) return route.fulfill({ json: { id: 'save-test', email: 'save@example.test', is_admin: true } });
    if (url.endsWith('/settings')) {
      if (state.settingsGate) await state.settingsGate.promise;
      return route.fulfill({ json: { catalogue_country: 'SE', preferred_language: language, ...state.settings } });
    }
    if (url.endsWith('/catalogue')) return route.fulfill({ json: { country: 'SE', types: [], products: [], details: {} } });
    if (url.endsWith('/project-groups')) {
      if (state.groupsGate) await state.groupsGate.promise;
      return state.groupsError ? route.fulfill({ status: 503, json: { detail: 'Synthetic list failure' } }) : route.fulfill({ json: state.groups });
    }
    if (url.endsWith('/projects')) {
      if (state.libraryGate) await state.libraryGate.promise;
      return route.fulfill({ json: state.plans });
    }
    if (/\/projects\/[^/]+$/.test(url)) return route.fulfill({ json: state.saved });
    if (url.endsWith('/health')) return route.fulfill({ json: { version: '15.1.0' } });
    return route.fulfill({ json: [] });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  return state;
};

const openSave = async (page, locale = en, edit = false) => {
  await page.goto(edit ? '/cutting?edit=edit-plan' : '/cutting');
  await page.locator('#board-thickness').fill('45');
  await page.locator('#board-width').fill('95');
  for (const [index, length, quantity] of [[0, 1200, 4], [1, 800, 4], [2, 450, 6]]) {
    if (index && !edit) await page.getByRole('button', { name: locale.workflow.addPart, exact: true }).click();
    await page.locator(`#length-${index}`).fill(String(length));
    await page.locator(`#quantity-${index}`).fill(String(quantity));
  }
  await page.getByRole('button', { name: locale.workflow.planTheCuts, exact: true }).click();
  await page.getByRole('button', { name: locale.ui.nameAndSave, exact: true }).click();
  await expect(page.locator('.board-save h1')).toHaveText(locale.workflow.saveThisPlan);
};

const capture = async (page, language, dark, state, width) => {
  if (!process.env.SAVE_CAPTURE_DIR || language !== 'sv-SE') return;
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({
    path: path.join(process.env.SAVE_CAPTURE_DIR, `implemented-board-save-${state}-${dark ? 'night' : 'day'}-${width}.png`),
    fullPage: true, animations: 'disabled',
  });
};

const expectTextContrast = async (page, selectors) => {
  const ratios = await page.evaluate(selectors => {
    const rgb = value => value.match(/[\d.]+/g).map(Number);
    const luminance = color => color.slice(0, 3).map(value => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
    return selectors.map(selector => {
      const element = document.querySelector(selector);
      let parent = element, background;
      while (parent) {
        const color = rgb(getComputedStyle(parent).backgroundColor);
        if (color.length === 3 || color[3] === 1) { background = color; break; }
        parent = parent.parentElement;
      }
      const a = luminance(rgb(getComputedStyle(element).color)), b = luminance(background);
      return { selector, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
  }, selectors);
  for (const { selector, ratio } of ratios) expect(ratio, selector).toBeGreaterThanOrEqual(4.5);
};

for (const [language, locale] of [['en-GB', en], ['sv-SE', sv], ['nb-NO', nb]]) {
  for (const dark of [false, true]) {
    test(`board save: ${language}, dark=${dark}`, async ({ page }) => {
      const state = await setup(page, { language, dark, groupGate: deferred(), planGate: deferred(), planError: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await openSave(page, locale);
      const form = page.locator('.board-save');
      const name = page.locator('#plan-name');
      const save = form.getByRole('button', { name: locale.workflow.savePlan, exact: true });
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        await expect(form.locator('.sec-card-status')).toHaveText(locale.boardSaveUi.enterName);
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        if ([1440, 390, 320].includes(width)) await capture(page, language, dark, 'empty', width);
      }
      await save.click();
      await expect(name).toBeFocused();
      await expect(name).toHaveAttribute('aria-invalid', 'true');
      expect(await name.evaluate(el => el.getBoundingClientRect().top >= document.querySelector('.plan-steps').getBoundingClientRect().bottom)).toBe(true);
      expect(state.planWrites).toHaveLength(0);
      await name.fill('Hyllstomme');
      await expect(form.locator('.sec-card-status')).toHaveText(locale.boardSaveUi.ready);
      await expectTextContrast(page, ['.board-save h1', '.board-save .step-lede', '.board-save .form-legend', '.board-save .sec-card-title', '.board-save .sec-card-status', '.board-save .form-label', '#plan-name', '#plan-project', '.board-save .synthetic', '.board-save .btn-order']);
      await page.locator('#plan-project').selectOption('__new__');
      const optionalName = form.getByRole('textbox', { name: `${locale.ui.newProjectName} ${locale.formUi.optionalMark}`, exact: true });
      await optionalName.fill('   ');
      await expect(form).toContainText(locale.documentUi.projectNameFallback.replace('{{name}}', 'Hyllstomme'));
      await expect(form).toContainText(locale.boardSaveUi.createOnSave);
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        await capture(page, language, dark, 'new', width);
      }
      await optionalName.press('Enter');
      await expect(form.locator('fieldset')).toHaveAttribute('aria-busy', 'true');
      await expect(name).toBeDisabled();
      await expect(optionalName).toBeDisabled();
      await expect(page.locator('#plan-project')).toBeDisabled();
      await expect(form.getByRole('button', { name: locale.workflow.backToPlan, exact: true })).toBeDisabled();
      await expect(page.locator('.plan-step-btn:enabled')).toHaveCount(0);
      // Even an explicit programmatic submission cannot bypass the pending guard.
      await form.evaluate(el => { el.requestSubmit(); el.requestSubmit(); });
      expect(state.groupWrites).toEqual([{ name: 'Hyllstomme' }]);
      await capture(page, language, dark, 'pending', 320);
      state.groupGate.release();
      await expect.poll(() => state.planWrites.length).toBe(1);
      await form.evaluate(el => el.requestSubmit());
      expect(state.planWrites).toHaveLength(1);
      state.planGate.release();
      await expect(form.locator('.board-save-error h2')).toBeFocused();
      await expectTextContrast(page, ['.board-save-error h2', '.board-save-error p']);
      await expect(name).toHaveValue('Hyllstomme');
      await expect(page.locator('#plan-project')).toHaveValue('created');
      await capture(page, language, dark, 'error', 320);
      state.planError = false;
      await form.getByRole('button', { name: locale.boardSaveUi.retrySave, exact: true }).click();
      await expect(form.locator('h1')).toHaveText(locale.boardSaveUi.savedTitle);
      await expect(form.locator('h1')).toBeFocused();
      expect(state.groupWrites).toHaveLength(1);
      expect(state.planWrites).toHaveLength(2);
      await expect(form.locator('.saved-mark')).toContainText('Hyllstomme');
      await expect(form.getByRole('button', { name: /Move|Flytt/ })).toHaveCount(0);
      const open = form.getByRole('link', { name: locale.projectUi.openPlan, exact: true });
      await expect(open).toHaveAttribute('href', '/cutting/plan/saved-plan');
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 1000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        await capture(page, language, dark, 'saved', width);
      }
      await open.click();
      await expect(page).toHaveURL(/\/cutting\/plan\/saved-plan$/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hyllstomme');
      expect(state.unexpected).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test('unknown projects block saving and retry restores the selector without losing the name', async ({ page }) => {
  const state = await setup(page, { groupsGate: deferred(), groupsError: true });
  await openSave(page);
  await page.locator('#plan-name').fill('Rails');
  await expect(page.locator('.board-save')).toContainText(en.boardSaveUi.projectsLoading);
  await expect(page.locator('.board-save button[type=submit]')).toBeDisabled();
  await expect(page.locator('.is-optional')).toHaveCount(0);
  await page.locator('.board-save').evaluate(form => form.requestSubmit());
  expect(state.groupWrites).toHaveLength(0);
  state.groupsGate.release();
  const retry = page.getByRole('button', { name: en.boardSaveUi.retryProjects });
  await expect(retry).toBeVisible();
  state.groupsError = false;
  await retry.click();
  await expect(page.locator('#plan-project')).toBeFocused();
  await expect(page.locator('#plan-name')).toHaveValue('Rails');
  await page.locator('.board-save button[type=submit]').click();
  await expect(page.locator('.board-save h1')).toHaveText(en.boardSaveUi.savedTitle);
  expect(state.groupWrites).toHaveLength(0);
  expect(state.planWrites[0].body.project_group_id).toBe('shelves');
});

test('first-project default, project-creation error and long names remain usable at 320px', async ({ page }) => {
  const state = await setup(page, { groups: [], groupError: true });
  await page.setViewportSize({ width: 320, height: 844 });
  await openSave(page);
  const optional = page.getByRole('textbox', { name: 'New project name (optional)' });
  await expect(optional).toHaveValue('My plans');
  const name = 'LongUnbrokenPlanName'.repeat(12);
  await page.locator('#plan-name').fill(name);
  await optional.fill('');
  await page.locator('.board-save button[type=submit]').click();
  await expect(page.locator('.board-save-error h2')).toHaveText(en.boardSaveUi.projectFailed);
  await expect(page.locator('.board-save-error h2')).toBeFocused();
  expect(state.planWrites).toHaveLength(0);
  await expect(optional).toHaveValue('');
  state.groupError = false;
  await page.getByRole('button', { name: en.boardSaveUi.retrySave }).click();
  await expect(page.locator('.saved-mark h2')).toHaveText(name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('leaving during project creation prevents an unsent plan write', async ({ page }) => {
  const state = await setup(page, { groups: [], groupGate: deferred() });
  await openSave(page);
  await page.locator('#plan-name').fill('Rails');
  await page.locator('.board-save button[type=submit]').click();
  await expect.poll(() => state.groupWrites.length).toBe(1);
  await page.locator('.app-wordmark').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.hp-h1')).toBeVisible();
  state.groupGate.release();
  await page.getByRole('link', { name: /Board cutting/ }).first().click();
  await expect(page.locator('#board-thickness')).toBeVisible();
  expect(state.planWrites).toHaveLength(0);
});

test('update keeps confirmation and writes to the original saved ID, not a new plan', async ({ page }) => {
  const state = await setup(page, { plans: [{
    id: 'edit-plan', name: 'Shelf', project_group_id: 'shelves',
    parts_data: [{ length: 1200, quantity: 4 }, { length: 800, quantity: 4 }, { length: 450, quantity: 6 }],
    board_lengths: [2400, 3000], saw_blade_width: 3, board_thickness: 45, board_width: 95,
  }] });
  await openSave(page, en, true);
  const submit = page.getByRole('button', { name: en.workflow.updatePlan, exact: true });
  await submit.click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(submit).toBeFocused();
  expect(state.planWrites).toHaveLength(0);
  await submit.click();
  await page.getByRole('button', { name: en.ui.updateExistingPlan, exact: true }).click();
  await expect(page.locator('.board-save h1')).toHaveText(en.boardSaveUi.savedTitle);
  await expect(page.locator('.board-save h1')).toBeFocused();
  expect(state.planWrites).toHaveLength(1);
  expect(state.planWrites[0]).toMatchObject({ method: 'PUT', url: '/api/projects/edit-plan' });
  await expect(page.getByRole('link', { name: en.projectUi.openPlan, exact: true })).toHaveAttribute('href', '/cutting/plan/edit-plan');
});

for (const [delayed, currency] of [[false, 'NOK'], [true, 'SEK'], [false, null]]) test(`Board retains its ${currency || 'legacy SEK'} quote (delayed settings: ${delayed})`, async ({ page }) => {
  const settingsGate = delayed ? deferred() : null;
  const libraryGate = delayed ? null : deferred();
  const state = await setup(page, {
    settingsGate, libraryGate, settings: { default_board_lengths: [5000], default_saw_blade_width: 7, default_currency: 'EUR' },
    plans: [{
      id: 'edit-plan', name: 'Rails', project_group_id: 'shelves',
      parts_data: [{ length: 1200, quantity: 1 }], board_lengths: [2400], saw_blade_width: 3,
      board_thickness: 45, board_width: 95,
      board_costs: { currency, board_costs: { 2400: { price_per_meter: 9 } } },
    }],
  });
  const settingsRead = page.waitForResponse(response => /\/api\/settings\/?$/.test(response.url()));
  await page.goto('/cutting?edit=edit-plan');
  if (libraryGate) {
    await settingsRead;
    libraryGate.release();
  }
  await page.getByRole('button', { name: en.workflow.planTheCuts, exact: true }).click();
  await expect(page.getByRole('button', { name: en.ui.nameAndSave, exact: true })).toBeVisible();
  if (settingsGate) {
    settingsGate.release();
    await settingsRead;
  }
  await page.getByRole('button', { name: en.ui.nameAndSave, exact: true }).click();
  await page.getByRole('button', { name: en.workflow.updatePlan, exact: true }).click();
  await page.getByRole('button', { name: en.ui.updateExistingPlan, exact: true }).click();
  await expect(page.locator('.board-save h1')).toHaveText(en.boardSaveUi.savedTitle);
  expect(state.calculations[0]).toMatchObject({ available_board_lengths: [2400], saw_blade_width: 3, cost_analysis: { currency: currency || 'SEK' } });
  expect(state.planWrites[0].body).toMatchObject({ board_lengths: [2400], saw_blade_width: 3, board_costs: { currency: currency || 'SEK' } });
});
