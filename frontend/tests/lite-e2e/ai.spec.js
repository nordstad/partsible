import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const skill = readFileSync('../skills/partsible/SKILL.md', 'utf8');
const example = skill.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1];

test('a chat draft opens editable planners and only saved work enters a local backup', async ({ page, browser }) => {
  const requests = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) requests.push(request);
  });
  await page.goto('/');
  const launcher = page.getByRole('link', { name: /Use with AI/ });
  await expect(launcher).toBeVisible();
  expect(requests.some(r => r.url().includes('UseWithAI-'))).toBe(false);
  await launcher.click();
  await page.getByRole('button', { name: 'Try a utility room example' }).click();
  await expect(page.getByRole('heading', { name: 'Utility room' })).toBeVisible();
  await expect(page.getByText('Available stock (mm): 1220 × 2440, 1525 × 3050')).toBeVisible();
  expect(requests.some(r => r.url().includes('/pyodide/'))).toBe(false);
  const open = name => page.getByRole('button', { name: `Open plan: ${name}` }).click();
  const back = () => page.getByRole('link', { name: /Back to imported draft/ }).click();
  await open('Bench frame');
  await expect(page.locator('#length-0')).toHaveValue('750');
  await expect(page.locator('#quantity-0')).toHaveValue('4');
  await expect(page.getByLabel('Width (mm)', { exact: true })).toHaveValue('95');
  await expect(page.getByLabel('Board length in millimetres, row 1')).toHaveValue('2400');
  await expect(page.locator('#length-2')).toHaveValue('510');
  expect(JSON.stringify(await page.evaluate(() => history.state))).not.toContain('Utility room');
  await page.locator('#length-0').fill('745');
  await page.getByRole('button', { name: /Plan the cuts/ }).click();
  await page.getByRole('button', { name: /Name and save/ }).click({ timeout: 120000 });
  await expect(page.locator('#plan-name')).toHaveValue('Bench frame');
  await expect(page.getByLabel('New project name')).toHaveValue('Utility room');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: /plan saved/i })).toBeVisible();
  await back();
  await open('Worktop and shelves');
  await expect(page.locator('#sheet-width-sheet_1')).toHaveValue('1220');
  await expect(page.locator('#sheet-width-sheet_2')).toHaveValue('1525');
  await expect(page.locator('#sheet-thickness')).toHaveValue('18');
  await expect(page.locator('.sheet-rotation input')).not.toBeChecked();
  await page.getByRole('button', { name: /Prices & optimisation/ }).click();
  await page.locator('#sheet-price-sheet_1').fill('690');
  await page.locator('#sheet-price-sheet_2').fill('1590');
  await page.getByRole('button', { name: /Plan the sheet cuts/ }).click();
  await expect(page.getByText('Total: 1,590.00 SEK')).toBeVisible();
  await page.getByRole('button', { name: /Change the parts/ }).click();
  await page.getByText('Lowest cost', { exact: true }).click();
  await page.getByRole('button', { name: /Plan the sheet cuts/ }).click();
  await expect(page.getByText('Total: 1,380.00 SEK')).toBeVisible();
  await expect(page.locator('.sheet-selected-facts')).toHaveText('2 parts');
  await page.getByRole('button', { name: /Name and save/ }).click();
  await expect(page.locator('#plan-project option:checked')).toHaveText('Utility room');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: /plan saved/i })).toBeVisible();
  await back();
  await open('Splashback');
  await expect(page.locator('#tile-surface-width')).toHaveValue('2400');
  await expect(page.locator('#tile-height')).toHaveValue('75');
  await expect(page.locator('#custom-tile-material')).toHaveValue('Sage ceramic');
  await page.getByRole('button', { name: 'Calculate layout' }).click();
  await page.getByRole('button', { name: /Name and save/ }).click();
  await expect(page.locator('#tile-plan-name')).toHaveValue('Splashback');
  await back();
  await open('Corner walls');
  await expect(page.getByLabel('Manufacturer')).toHaveValue('Example');
  await expect(page.locator('#wallpaper-repeat')).toHaveValue('640');
  await page.getByRole('button', { name: 'Measure the room →', exact: true }).click();
  await expect(page.getByLabel('Wall width (mm)').first()).toHaveValue('3500');
  await expect(page.getByText('East', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: /Create plan/ }).click();
  await expect(page.getByRole('heading', { name: 'Your wallpaper plan' })).toBeVisible();
  await back();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^partsible-backup-\d{4}-\d\d-\d\d\.json$/);
  const { stores } = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(stores.groups).toHaveLength(1);
  expect(stores.projects[0].name).toBe('Bench frame');
  expect(stores.sheet_projects[0].project_group_id).toBe(stores.projects[0].project_group_id);
  expect(stores.tile_projects).toHaveLength(0);
  expect(stores.wallpaper_projects).toHaveLength(0);
  await page.reload();
  await expect(page.getByLabel('Project JSON')).toHaveValue('');
  expect(requests.every(r => r.method() === 'GET' && new URL(r.url()).origin === new URL(page.url()).origin && !r.url().includes('Utility'))).toBe(true);

  // Restore in a new browser profile with no previous site data.
  const fresh = await browser.newPage();
  try {
    await fresh.goto(new URL('/#/dashboard', page.url()).href);
    await fresh.getByRole('button', { name: 'Backup', exact: true }).click();
    await fresh.getByLabel('Backup file', { exact: true }).setInputFiles(await download.path());
    const review = fresh.getByRole('region', { name: 'Review backup restore' });
    await expect(review).toBeVisible({ timeout: 120000 });
    await expect(review).toContainText('Defaults — add 0, replace 1');
    await review.getByRole('checkbox').check();
    await review.getByRole('button', { name: 'Replace and restore' }).click();
    await expect(fresh.getByText('Restored 2 plans and 1 projects.')).toBeVisible();
    await expect(fresh.getByRole('link', { name: /Utility room/ })).toBeVisible();
  } finally { await fresh.close(); }
});

test('each purchased profile keeps its own available lengths', async ({ page }) => {
  const board = { type: 'board', material: 'Pine C24', thickness: 45, parts: [{ length: 2400, quantity: 2 }] };
  const plans = [
    { ...board, name: 'Rails', width: 95, stockLengths: [3000, 3600, 4800] },
    { ...board, name: 'Beams', width: 145, stockLengths: [3600, 5400] },
  ];
  await page.goto('/#/ai');
  await page.getByLabel('Project JSON').fill(JSON.stringify({ version: 1, name: 'Deck', plans }));
  await page.getByRole('button', { name: 'Review draft' }).click();
  for (const plan of plans) {
    const row = page.getByRole('listitem').filter({ hasText: plan.name });
    await expect(row).toContainText(`Pine C24 · 45 × ${plan.width} mm`);
    await expect(row).toContainText(`Available stock (mm): ${plan.stockLengths.join(', ')}`);
    await row.getByRole('button').click();
    const lengths = page.getByLabel(/Board length in millimetres, row/);
    await expect(lengths).toHaveCount(plan.stockLengths.length);
    for (const [index, length] of plan.stockLengths.entries()) {
      await expect(lengths.nth(index)).toHaveValue(String(length));
    }
    await page.getByRole('link', { name: /Back to imported draft/ }).click();
  }
});

test('missing stock stays blank and reopening a plan restores the original inputs', async ({ page }) => {
  const plans = [
    { type: 'board', name: 'Rail', parts: [{ length: 242, quantity: 3 }] },
    { type: 'sheet', name: 'Panel', parts: [{ width: 900, height: 300, quantity: 1 }] },
    { type: 'tile', name: 'Floor', surface: 'floor', width: 3000, height: 2000, tileWidth: 1200, tileHeight: 180 },
  ];
  await page.goto('/#/ai');
  await page.getByLabel('Project JSON').fill('```json\n' + JSON.stringify({ version: 1, name: 'House', plans }) + '\n```');
  await expect(page.getByRole('button', { name: 'Try a utility room example' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Review draft' }).click();
  await expect(page.getByText(/Add your supplier’s sizes/)).toHaveCount(2);
  const back = () => page.getByRole('link', { name: /Back to imported draft/ }).click();
  await page.getByRole('button', { name: 'Open plan: Rail' }).click();
  await expect(page.locator('#saw-kerf')).toHaveValue('');
  await expect(page.getByLabel('Board length in millimetres, row 1')).toHaveValue('');
  await page.locator('#length-0').fill('240');
  await back();
  await page.getByRole('button', { name: 'Open plan: Rail' }).click();
  await expect(page.locator('#length-0')).toHaveValue('242');
  await back();
  await page.getByRole('button', { name: 'Open plan: Panel' }).click();
  await expect(page.locator('#sheet-width-sheet_1')).toHaveValue('');
  await expect(page.locator('#sheet-kerf')).toHaveValue('');
  await expect(page.locator('.sheet-rotation input')).not.toBeChecked();
  await back();
  await page.getByRole('button', { name: 'Open plan: Floor' }).click();
  await expect(page.locator('#tile-perimeter')).toHaveValue('10');
  await expect(page.locator('#tile-joint-width')).toHaveValue('0');
});

test('ideas append to editable notes and copy only the request and skill instructions', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.copiedText = text; } },
  }));
  await page.goto('/#/ai');
  const prompt = page.getByLabel('Your prompt');
  await prompt.fill('For my garden studio');
  await page.getByRole('button', { name: 'Bench frame' }).click();
  await expect(prompt).toBeFocused();
  await expect(prompt).toHaveValue(/^For my garden studio\n\nPlan a pine bench/);
  await page.getByRole('button', { name: 'Shelves', exact: true }).click();
  await expect(prompt).toHaveValue(/bench frame[\s\S]+birch plywood/);
  const edited = (await prompt.inputValue()).replace('750 mm', '740 mm');
  await prompt.fill(edited);
  await page.getByLabel('Project JSON').fill('Private draft data');
  await page.getByRole('button', { name: 'Copy prompt and instructions' }).click();
  await expect(page.getByText('Copied', { exact: true })).toBeVisible();
  const copied = await page.evaluate(() => window.copiedText);
  expect(copied).toContain('# Prepare a Partsible project');
  expect(copied).toContain('## Check local stock');
  expect(copied).toContain('Ask which lengths my yard sells.');
  expect(copied).toContain(edited);
  expect(copied).not.toContain('Private draft data');
  await prompt.fill('Different job');
  await expect(page.getByText('Copied', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(prompt).toHaveValue('');
});

test('skill download, manual copy fallback, file errors and correction', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.goto('/#/ai');
  await page.getByRole('button', { name: 'Copy AI instructions' }).click();
  await expect(page.getByLabel('Copy AI instructions')).toHaveValue(/# Prepare a Partsible project/);
  await page.getByLabel('Your prompt').fill('Help me lay a floor');
  await page.getByRole('button', { name: 'Copy prompt and instructions' }).click();
  await expect(page.getByLabel('Copy prompt and instructions')).toHaveValue(/Help me lay a floor/);
  await page.getByRole('button', { name: /Advanced: install/ }).click();
  await expect(page.locator('code')).toHaveText('npx skills add nordstad/partsible --skill partsible');
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download SKILL.md' }).click();
  expect(readFileSync(await (await downloading).path(), 'utf8')).toBe(skill);
  const profileDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download example supplier profile/ }).click();
  const profile = await profileDownload;
  expect(profile.suggestedFilename()).toBe('supplier.example.yaml');
  expect(readFileSync(await profile.path(), 'utf8')).toBe(skill.match(/```yaml\r?\n([\s\S]*?)\r?\n```/)[1]);
  const file = page.locator('input[type=file]');
  const upload = content => file.setInputFiles({ name: 'test.partsible', mimeType: 'application/json', buffer: Buffer.from(content) });
  await upload('{"app":"partsible-lite","format":1,"stores":{}}');
  await expect(page.locator('#draft-error')).toContainText('Import backup');
  await expect(page.getByLabel('Project JSON')).toHaveValue('');
  await upload(example.replace('750', '750.5'));
  await expect(page.locator('#draft-error')).toContainText('parts[0].length');
  await upload(example);
  await page.getByRole('button', { name: 'Edit JSON' }).click();
  expect(JSON.parse(await page.getByLabel('Project JSON').inputValue())).toEqual(JSON.parse(example));
  await page.getByRole('button', { name: 'Review draft' }).click();
  await page.getByRole('button', { name: 'Clear draft' }).click();
  await expect(page.getByLabel('Project JSON')).toHaveValue('');
});
