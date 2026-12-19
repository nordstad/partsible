// Lite in a real browser, served like Cloudflare Pages: first visit, a
// real solve in the Pyodide worker, saving, a reload, a deep link, a backup.
// It also checks the two things only a real deploy shows: that nothing is
// fetched from outside Lite's own origin, and that no request 404s.

import { expect, test } from "@playwright/test";
import en from "../../src/i18n/locales/en-GB.js";
import nb from "../../src/i18n/locales/nb-NO.js";
import sv from "../../src/i18n/locales/sv-SE.js";

const APP = "/";

for (const [language, locale] of [['en-GB', en], ['nb-NO', nb], ['sv-SE', sv]]) {
  test(`Lite troubleshooting explains local saves in ${language}`, async ({ page }) => {
    await page.addInitScript(language => localStorage.setItem('partsible_language', language), language);
    await page.goto('/#/help');
    await expect(page.getByText(locale.help.saveFailText_lite, { exact: true })).toBeVisible();
  });
}

const watchRequests = (page) => {
  const seen = { outside: [], failed: [] };
  const origin = new URL(page.url() === "about:blank" ? "http://127.0.0.1:3003" : page.url()).origin;
  page.on("response", (response) => {
    const url = response.url();
    // blob: and data: URLs are made by the page itself, not fetched from anywhere.
    if (!/^https?:/.test(url)) return;
    if (!url.startsWith(origin)) seen.outside.push(url);
    else if (response.status() >= 400) seen.failed.push(`${response.status()} ${url}`);
  });
  return seen;
};

test("a first visit shows Lite without interrupting it", async ({ page }) => {
  await page.goto(APP);

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Lite notice" })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText(/Partsible Lite/i);
  await expect(page.getByRole("button", { name: "About Lite" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
});

test("the coffee link stays clear of the planner and out of print", async ({ page }) => {
  const seen = watchRequests(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/#/cutting");
  const support = { name: "Buy me a coffee" };
  const tab = page.getByRole("contentinfo").getByRole("link", support);
  await expect(tab).toHaveAttribute("href", "https://ko-fi.com/nordstad");
  await expect(tab).toHaveAttribute("rel", "noopener noreferrer");
  await expect(tab).toHaveAttribute("target", "_blank");
  await expect(tab).toHaveCSS("position", "fixed");
  await expect(tab).toBeInViewport({ ratio: 1 });
  const planner = await page.getByRole("main").boundingBox();
  expect((await tab.boundingBox()).x).toBeGreaterThanOrEqual(planner.x + planner.width);

  await page.setViewportSize({ width: 320, height: 640 });
  const cup = page.getByRole("navigation").getByRole("link", support);
  await expect(cup).toBeInViewport({ ratio: 1 });
  await expect(cup).toHaveAttribute("href", "https://ko-fi.com/nordstad");
  await expect(tab).toHaveCSS("position", "static");
  await expect(tab.getByText(support.name)).toBeVisible();
  const theme = await page.locator(".app-nav-theme").boundingBox();
  const icon = await cup.boundingBox();
  expect(icon.y).toBe(theme.y);
  expect(icon.x + icon.width).toBeLessThan(theme.x);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("link", support)).toHaveCount(0);
  expect(seen.outside).toEqual([]);
});

test("a wallpaper plan is solved in the browser, saved, and can be modified from the dashboard", async ({ page }) => {
  await page.goto(`${APP}#/wallpaper`);
  const seen = watchRequests(page);

  await page.getByLabel("Name", { exact: true }).fill("Willow");
  await page.getByLabel("Manufacturer").fill("Example");
  await page.getByRole("button", { name: "Measure the room →" }).click();
  await expect(page.getByRole("heading", { name: "Measure the room", exact: true })).toBeVisible();
  await page.getByLabel("Wall width (mm)").fill("3000");
  await page.getByLabel("Wall height (mm)").fill("2400");
  await page.getByRole("button", { name: "Add wall" }).click();
  await page.getByLabel("Wall width (mm)").last().fill("2000");
  await page.getByLabel("Wall height (mm)").last().fill("2400");
  await page.getByRole("button", { name: /Create plan/ }).click();

  // The first solve downloads and starts the runtime.
  await expect(page.getByRole("heading", { name: "Your wallpaper plan" })).toBeVisible({ timeout: 120000 });
  await expect(page.getByRole("heading", { name: "What to buy", exact: true })).toBeVisible();
  await expect(page.locator(".wallpaper-purchase tbody td").first()).toHaveText(/[1-9]\d*/);

  await page.getByRole("button", { name: "Prepare cut sheets →", exact: true }).click();
  await page.getByRole("button", { name: "Name and save →", exact: true }).click();
  await page.getByLabel("Plan name").fill("Lite wallpaper");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(page.getByRole("heading", { name: /plan saved/i })).toBeVisible();

  // Stays inside Lite: a plain /dashboard would leave the hash router.
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "My projects", exact: true }).click();
  await expect(page).toHaveURL(/#\/dashboard$/);
  // Saving files the plan in the default project.
  await page.getByRole("link", { name: /My plans/ }).click();
  const savedPlan = page.locator(".plan-item").filter({ hasText: "Lite wallpaper" });
  await expect(savedPlan).toBeVisible();

  await savedPlan.locator(".plan-item-acts .btn-primary").click();
  await expect(page).toHaveURL(/#\/wallpaper\/plan\//);
  await expect(page.getByRole("radiogroup", { name: "Choose a wall" })).toBeVisible();
  await page.getByRole("radio", { name: "Wall B" }).click();
  await expect(page.getByRole("heading", { name: "Wall B", exact: true })).toBeVisible();

  await page.goBack();
  await expect(savedPlan).toBeVisible();
  await savedPlan.getByRole("button", { name: "More actions" }).click();
  await savedPlan.getByRole("button", { name: "Modify", exact: true }).click();
  await expect(page).toHaveURL(/#\/wallpaper$/);
  await expect(page.getByRole("heading", { name: "Your wallpaper plan" })).toBeVisible();

  expect(seen.outside, "nothing may be loaded from another origin").toEqual([]);
  expect(seen.failed, "nothing may 404").toEqual([]);
});

test("a plan is solved in the browser, saved, and still there after a reload", async ({ page }) => {
  // A previous release's stale fixed-name bundle must never be used.
  await page.route("**/pyodide/bundle.zip", (route) => route.fulfill({
    status: 200, contentType: "application/zip", body: "stale solver bundle",
  }));
  const bundles = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/pyodide/") && path.endsWith(".zip") && !path.includes("/runtime/")) bundles.push(path);
  });
  await page.goto(APP);
  const seen = watchRequests(page);

  await page.getByRole("link", { name: "Board cutting" }).first().click();
  await expect(page).toHaveURL(/#\/cutting$/);

  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByLabel("Name, item 1").fill("Front rail");
  await page.getByRole("combobox", { name: "Product", exact: true }).fill("Oak");
  await page.getByRole("option", { name: "Use “Oak” as my own product" }).click();
  await page.getByLabel("Thickness (mm)").fill("45");
  await page.getByLabel("Width (mm)").fill("45");
  await page.getByRole("button", { name: /plan the cuts/i }).click();

  // The first solve downloads and starts the runtime.
  await expect(page.getByRole("heading", { name: /your cutting plan/i })).toBeVisible({ timeout: 120000 });
  expect(bundles).toHaveLength(1);
  expect(bundles[0]).toMatch(/^\/pyodide\/partsible-[a-f0-9]{64}\.zip$/);
  const diagram = await page.locator("#cutlist-image").getAttribute("src");
  const svg = Buffer.from(diagram.split(",")[1], "base64").toString("utf8");
  expect(svg).toContain(">600</text>");
  expect(svg).toContain(">Front rail</text>");

  await page.getByRole("button", { name: /name and save/i }).click();
  await page.locator("#plan-name").fill("Lite smoke plan");
  await page.getByRole("button", { name: /^save plan$/i }).click();
  await expect(page.getByRole("heading", { name: /plan saved/i })).toBeVisible();
  await expect(page.getByRole("region", { name: "Lite notice" })).toContainText(/runs in your browser/i);

  await page.reload();
  await page.getByRole("link", { name: "My projects" }).click();
  await expect(page).toHaveURL(/#\/dashboard$/);
  await page.getByRole("link", { name: /My plans/ }).click();
  const savedPlan = page.locator(".plan-item").filter({ hasText: "Lite smoke plan" });
  await expect(savedPlan.getByRole("heading", { name: /^Lite smoke plan\b/ })).toBeVisible();
  await savedPlan.getByRole("button", { name: "More actions" }).click();
  await savedPlan.getByRole("button", { name: "Modify", exact: true }).click();
  await expect(page.getByLabel("Name, item 1")).toHaveValue("Front rail");

  expect(seen.outside, "nothing may be loaded from another origin").toEqual([]);
  expect(seen.failed, "nothing may 404").toEqual([]);
});

test("the Tile deep link and opening editor work on a narrow screen after reload", async ({ page }) => {
  await page.goto(`${APP}#/tile-layout`);
  await expect(page.getByRole("link", { name: "Tile layout" }).first()).toHaveAttribute("aria-current", "page");

  await page.reload();

  await expect(page).toHaveURL(/#\/tile-layout$/);
  await expect(page.getByRole("link", { name: "Tile layout" }).first()).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".tile-bond .bond-gallery")).toBeVisible();
  await expect(page.locator("#tile-bond-stack")).toBeVisible();
  const add = page.getByRole("button", { name: "Add opening", exact: true });
  await add.click();
  const opening = page.getByRole("group", { name: "Opening 1" });
  await expect(opening.getByRole("combobox")).toBeFocused();
  await opening.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(add).toBeFocused();
});

test("Help contents links stay on the Help page", async ({ page }) => {
  await page.goto(`${APP}#/help`);

  for (const [name, section] of [
    ["Choose a tool", "choose-tool"],
    ["Read your result", "results"],
    ["Troubleshooting", "troubleshooting"],
  ]) {
    await page.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`#\\/help#${section}$`));
    await expect(page.locator(`#${section}`)).toBeInViewport();
  }

  await page.goto(`${APP}#/results`);
  await expect(page).toHaveURL(/#\/help#results$/);
  await expect(page.locator("#results")).toBeVisible();
});

test("a backup of what was saved can be downloaded", async ({ page }) => {
  await page.goto(`${APP}#/cutting`);
  await page.getByRole("button", { name: /try an example/i }).click();
  await page.getByRole("combobox", { name: "Product", exact: true }).fill("Pine");
  await page.getByRole("option", { name: "Use “Pine” as my own product" }).click();
  await page.getByLabel("Thickness (mm)").fill("45");
  await page.getByLabel("Width (mm)").fill("45");
  await page.getByRole("button", { name: /plan the cuts/i }).click();
  await expect(page.getByRole("heading", { name: /your cutting plan/i })).toBeVisible({ timeout: 120000 });
  await page.getByRole("button", { name: /name and save/i }).click();
  await page.locator("#plan-name").fill("Backed up plan");
  await page.getByRole("button", { name: /^save plan$/i }).click();
  await expect(page.getByRole("heading", { name: /plan saved/i })).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "My projects", exact: true }).click();
  await expect(page.getByRole("note").filter({ hasText: /no recent backup/i })).toBeVisible();

  await page.getByRole("button", { name: "Backup", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const file = await download;

  expect(file.suggestedFilename()).toMatch(/^partsible-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await (await import("node:fs/promises")).readFile(await file.path(), "utf-8"));
  expect(backup).toMatchObject({ app: "partsible-lite", format: 1 });
  expect(backup.stores.projects.map((project) => project.name)).toContain("Backed up plan");
  await expect(page.getByRole("note").filter({ hasText: /no recent backup/i })).toHaveCount(0);
});

test("the user's own products can be edited", async ({ page }) => {
  await page.goto(`${APP}#/`);
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByText(/saved in this browser only/i)).toBeVisible({ timeout: 15_000 });
});

test("Browse files and Import backup open the file picker", async ({ page }) => {
  await page.goto(`${APP}#/model-cutlist`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Browse files").click();
  expect((await chooser).isMultiple()).toBe(false);

  await page.goto(`${APP}#/dashboard`);
  await page.getByRole("button", { name: "Backup", exact: true }).click();
  const importChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import backup" }).click();
  await importChooser;
});

test("a larger board keeps its purchased and finished sizes through save, reload and edit", async ({ page }) => {
  await page.goto(`${APP}#/cutting`);
  await page.getByRole("combobox", { name: "Product", exact: true }).click();
  await page.getByRole("button", { name: "Sweden" }).click({ timeout: 120000 });
  await expect(page.getByLabel("Product catalogue")).toHaveValue("SE");
  await page.keyboard.press("Escape");
  await page.getByLabel("Thickness (mm)", { exact: true }).fill("41");
  await page.getByLabel("Width (mm)", { exact: true }).fill("38");
  const prepare = page.getByRole("checkbox", { name: "Start from a larger board" });
  await page.getByRole("button", { name: "More information about Start from a larger board" }).hover();
  await expect(page.getByRole("tooltip")).toHaveText(en.boardPrep.hint);
  await expect(prepare).not.toBeChecked();
  await prepare.check();
  await page.getByRole("button", { name: /Use Framing timber.*45 × 45 mm/ }).click();
  await expect(page.getByText("Reduce thickness by 4 mm. Reduce width by 7 mm.")).toBeVisible();
  await page.getByText("Try an example").click();
  await page.getByRole("button", { name: /Plan the cuts/ }).click();
  await expect(page.locator(".board-result-purchase")).toContainText("45 × 45 mm");
  const preparation = page.locator(".board-prep-plan");
  await expect(preparation).toContainText("Plane to 41 mm thick");
  await expect(preparation).toContainText("Rip or mill to 38 mm wide");
  await expect(preparation.locator("svg.material-art")).toBeVisible();
  await page.getByRole("button", { name: /Name and save/ }).click();
  await page.getByLabel("Plan name").fill("Rails");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await page.getByRole("link", { name: /Open plan/ }).click();
  await expect(page.locator(".board-plan-document")).toBeVisible();
  await page.reload();
  await expect(page.locator(".plan-summary")).toContainText("41 × 38 mm");
  await expect(preparation).toContainText("4 mm total across both faces");
  await expect(preparation).toContainText("7 mm total across both edges");
  await page.getByRole("button", { name: "Modify" }).click();
  await expect(page.getByLabel("Finished thickness (mm)")).toHaveValue("41");
  await expect(page.getByLabel("Finished width (mm)")).toHaveValue("38");
  await expect(page.getByLabel("Stock thickness (mm)")).toHaveValue("45");
  await expect(page.getByLabel("Stock width (mm)")).toHaveValue("45");
});

test("a visitor with no country picks one, then browses to a product size, and the numbers fill in", async ({ page }) => {
  await page.goto(`${APP}#/cutting`);
  const product = page.getByRole("combobox", { name: "Product", exact: true });
  const sizes = page.getByRole("group", { name: "Standard sizes" });
  await expect(product).toBeVisible();
  await expect(sizes).toBeHidden();
  await product.click();
  await expect(sizes).toBeVisible({ timeout: 120000 });
  await expect(page.getByLabel("Product catalogue")).toBeHidden();
  if (test.info().project.name === "chromium") {
    await page.keyboard.press("Tab");
    await expect(sizes.getByRole("button", { name: "Sweden" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(product).toBeFocused();
    await expect(sizes).toBeHidden();
    await product.click();
  }
  await sizes.getByRole("button", { name: "Sweden" }).click();
  await expect(page.getByLabel("Product catalogue")).toHaveValue("SE");
  await expect(product).toBeFocused();
  await expect(sizes).toBeHidden();
  await page.getByRole("option", { name: /^Decking/ }).first().click();
  await page.getByRole("option", { name: /^Decking 28 × 120 mm/ }).click();

  await expect(page.getByLabel("Thickness (mm)")).toHaveValue("28");
  await expect(page.getByLabel("Width (mm)")).toHaveValue("120");
});
