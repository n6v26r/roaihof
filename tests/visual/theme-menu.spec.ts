import { expect, test, type BrowserContext, type Page } from '@playwright/test';

type Vote = 'up' | 'down';
type VoteState = { available: true; vote: Vote | null; counts: { up: number; down: number } };

const cookieName = 'roaihof-design';
const classicRoutes = [
  { name: 'home', path: '/', heading: 'Romanian AI Hall Of Fame', fullPage: true },
  { name: 'people', path: '/rankings/people', heading: 'People ranking' },
  { name: 'person', path: '/people/dedu-razvan-matei', heading: 'Dedu Răzvan-Matei', fullPage: true },
  { name: 'school', path: '/schools/school-colegiul-national-de-informatica-tudor-vianu', heading: 'Colegiul Național de Informatică "Tudor Vianu"' },
  { name: 'contest', path: '/contests/onia', heading: 'ONIA', fullPage: true },
  { name: 'sources', path: '/sources', heading: 'Sources', fullPage: true }
];

async function setDesignCookie(context: BrowserContext, value: 'new' | 'classic') {
  await context.addCookies([{ name: cookieName, value, url: 'http://127.0.0.1:4173', sameSite: 'Lax' }]);
}

async function openMenu(page: Page) {
  const trigger = page.getByRole('button', { name: 'Change theme', exact: true });
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('group', { name: 'Website theme', exact: true })).toBeVisible();
}

async function selectDesign(page: Page, name: 'New' | 'Classic') {
  const radio = page.getByRole('radio', { name, exact: true });
  // The visible icon label remains the pointer target for its visually hidden native input.
  await radio.locator('..').click();
  await expect(radio).toBeChecked();
}

async function mockVotes(page: Page, initial: VoteState = { available: true, vote: null, counts: { up: 17, down: 8 } }) {
  const state: VoteState = { ...initial, counts: { ...initial.counts } };
  const posts: Vote[] = [];
  let reads = 0;
  await page.route('**/api/theme-vote', async route => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { vote: Vote };
      expect(['up', 'down']).toContain(body.vote);
      posts.push(body.vote);
      if (state.vote !== body.vote) {
        if (state.vote) state.counts[state.vote]--;
        state.counts[body.vote]++;
        state.vote = body.vote;
      }
    } else {
      expect(route.request().method()).toBe('GET');
      reads++;
    }
    await route.fulfill({ json: state });
  });
  return { posts, reads: () => reads, result: () => structuredClone(state) };
}

async function expectNoPublicCounts(page: Page) {
  await expect(page.locator('.theme-vote-counts, [data-testid="theme-vote-up-count"], [data-testid="theme-vote-down-count"]')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Do you like the new theme more?', exact: true })).not.toContainText(/(?:New|Classic):\s*\d/);
}

async function noClipping(page: Page) {
  const issues = await page.evaluate(() => {
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('page scrolls horizontally');
    const elements = document.querySelectorAll<HTMLElement>('h1, .theme-menu-panel, .design-options, .design-option, .theme-vote, .theme-vote button, .field, .summary-card, .site-nav, .stat-card, .provenance-group[open], .provenance-bundle');
    for (const element of elements) {
      if (!element.checkVisibility()) continue;
      const box = element.getBoundingClientRect();
      if (box.left < -1 || box.right > innerWidth + 1) problems.push(`${element.className || element.tagName} outside viewport`);
      if (element.scrollWidth > element.clientWidth + 2) problems.push(`${element.className || element.tagName} clips content`);
    }
    if (innerWidth <= 1000) {
      for (const table of document.querySelectorAll<HTMLElement>('.table-shell')) {
        if (table.checkVisibility() && table.scrollWidth > table.clientWidth + 1) problems.push('mobile table scrolls horizontally');
      }
    }
    return problems;
  });
  expect(issues).toEqual([]);
}

test('design cookie applies before paint and survives navigation, reload and old preview URLs', async ({ context, page }) => {
  await setDesignCookie(context, 'classic');
  await mockVotes(page);
  await context.addInitScript(() => {
    const target = window as Window & { firstThemePaint?: { design?: string; headings: number; classicVisible: boolean; newVisible: boolean } };
    const record = () => {
      const headings = Array.from(document.querySelectorAll('main h1')).filter(element => element.checkVisibility({ visibilityProperty: true })).length;
      if (headings) target.firstThemePaint = {
        design: document.documentElement.dataset.design,
        headings,
        classicVisible: document.querySelector('.home-layout-classic')?.checkVisibility({ visibilityProperty: true }) ?? false,
        newVisible: document.querySelector('.home-layout-new')?.checkVisibility({ visibilityProperty: true }) ?? false
      };
      else requestAnimationFrame(record);
    };
    requestAnimationFrame(record);
  });
  await page.goto('/?design=ledger');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  await expect(page.locator('.home-layout-classic')).toBeVisible();
  await expect(page.locator('.home-layout-new')).toBeHidden();
  await expect(page.locator('main h1')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => (window as Window & { firstThemePaint?: unknown }).firstThemePaint)).toEqual({ design: 'classic', headings: 1, classicVisible: true, newVisible: false });

  await page.locator('.site-nav a[href="/rankings/people"]').click();
  await expect(page.locator('main h1')).toHaveText('People ranking');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  await page.goto('/?design=terminal');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  await openMenu(page);
  await expect(page.getByRole('radio', { name: 'Classic', exact: true })).toBeChecked();
  await selectDesign(page, 'New');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'ledger');
  await expect(page.locator('.home-layout-new')).toBeVisible();
  await expect(page.locator('.home-layout-classic')).toBeHidden();
  const cookie = (await context.cookies()).find(value => value.name === cookieName)!;
  expect(cookie.value).toBe('new');
  expect(cookie.path).toBe('/');
  expect(cookie.sameSite).toBe('Lax');
  expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 86_400);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'ledger');
});

test('design changes synchronize between tabs without a storage or cookie write loop', async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'The same browser storage implementation is covered in both desktop color schemes.');
  await mockVotes(page);
  const second = await context.newPage();
  await mockVotes(second);
  await page.goto('/');
  await second.goto('/');
  await openMenu(page);
  await selectDesign(page, 'Classic');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  await expect(second.locator('html')).toHaveAttribute('data-design', 'classic');
  await page.keyboard.press('Escape');
  await openMenu(second);
  await selectDesign(second, 'New');
  await expect(second.locator('html')).toHaveAttribute('data-design', 'ledger');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'ledger');
  await second.keyboard.press('Escape');

  const probes = await Promise.all([page, second].map(tab => tab.evaluate(async () => {
    let writes = 0;
    let changes = 0;
    let previous = document.documentElement.dataset.design;
    const setItem = Storage.prototype.setItem;
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!;
    Storage.prototype.setItem = function(key, value) {
      if (key.includes('design')) writes++;
      return setItem.call(this, key, value);
    };
    Object.defineProperty(Document.prototype, 'cookie', {
      ...cookie,
      set(value: string) {
        if (value.startsWith('roaihof-design=')) writes++;
        cookie.set!.call(this, value);
      }
    });
    const observer = new MutationObserver(() => {
      const current = document.documentElement.dataset.design;
      if (current !== previous) changes++;
      previous = current;
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-design'] });
    await new Promise(resolve => setTimeout(resolve, 750));
    observer.disconnect();
    Storage.prototype.setItem = setItem;
    Object.defineProperty(Document.prototype, 'cookie', cookie);
    return { writes, changes, design: document.documentElement.dataset.design };
  })));
  expect(probes).toEqual(Array(2).fill({ writes: 0, changes: 0, design: 'ledger' }));
});

test('theme menu supports keyboard selection, Escape, outside dismissal and independent light/dark selection', async ({ page }) => {
  const api = await mockVotes(page);
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Change theme', exact: true });
  await trigger.focus();
  expect(api.reads()).toBe(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'New', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Yes, I prefer New', exact: true })).toBeEnabled();
  await expectNoPublicCounts(page);
  await expect(page.locator('.design-option svg[aria-hidden="true"]')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot('new-theme-menu.png');
  await page.getByRole('radio', { name: 'New', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Classic', exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Classic', exact: true })).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  await expect(page).toHaveScreenshot('classic-theme-menu.png');
  await page.keyboard.press('Escape');
  await expect(page.locator('#theme-menu-panel')).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await openMenu(page);
  // The mobile panel covers the heading; the header's top-left padding stays exposed.
  await page.locator('.site-header').click({ position: { x: 2, y: 2 } });
  await expect(page.locator('#theme-menu-panel')).toBeHidden();
  const before = await page.locator('html').getAttribute('data-theme');
  await page.getByRole('button', { name: 'Switch light / dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', before === 'mocha' ? 'latte' : 'mocha');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
  expect(api.posts).toEqual([]);
});

test('votes are loaded on demand, saved explicitly, and changed without adding a second vote', async ({ page }) => {
  const api = await mockVotes(page);
  await page.goto('/');
  await openMenu(page);
  const up = page.getByRole('button', { name: 'Yes, I prefer New', exact: true });
  const down = page.getByRole('button', { name: 'No, I prefer Classic', exact: true });
  await expect(up).toBeEnabled();
  expect(api.result().counts).toEqual({ up: 17, down: 8 });
  await expectNoPublicCounts(page);
  await expect(up).toHaveAttribute('aria-pressed', 'false');
  await expect(down).toHaveAttribute('aria-pressed', 'false');
  expect(api.reads()).toBe(1);
  expect(api.posts).toEqual([]);

  await up.click();
  await expect(up).toHaveAttribute('aria-pressed', 'true');
  expect(api.result().counts).toEqual({ up: 18, down: 8 });
  await expectNoPublicCounts(page);
  await expect(page.getByRole('status')).toContainText('your vote was saved');
  await up.click();
  expect(api.result().counts).toEqual({ up: 18, down: 8 });
  expect(api.posts).toEqual(['up']);
  await down.click();
  await expect(up).toHaveAttribute('aria-pressed', 'false');
  await expect(down).toHaveAttribute('aria-pressed', 'true');
  expect(api.result().counts).toEqual({ up: 17, down: 9 });
  await expectNoPublicCounts(page);
  expect(api.posts).toEqual(['up', 'down']);

  await page.keyboard.press('Escape');
  await openMenu(page);
  await expect(down).toHaveAttribute('aria-pressed', 'true');
  await expect(down).toBeEnabled();
  expect(api.result().counts).toEqual({ up: 17, down: 9 });
  await expectNoPublicCounts(page);
  expect(api.reads()).toBe(2);
  expect(api.posts).toEqual(['up', 'down']);
});

test('unavailable voting and failed saves expose retry without reporting a successful vote', async ({ page }) => {
  let available = false;
  let failSave = true;
  const posts: Vote[] = [];
  let state: VoteState = { available: true, vote: 'down', counts: { up: 17, down: 8 } };
  await page.route('**/api/theme-vote', async route => {
    if (route.request().method() === 'GET') {
      await route.fulfill(available ? { json: state } : { status: 503, json: { available: false } });
      return;
    }
    const body = route.request().postDataJSON() as { vote: Vote };
    posts.push(body.vote);
    if (failSave) {
      await route.fulfill({ status: 500, json: { available: false } });
      return;
    }
    state = { available: true, vote: 'up', counts: { up: 18, down: 7 } };
    await route.fulfill({ json: state });
  });
  await page.goto('/');
  await openMenu(page);
  const up = page.getByRole('button', { name: 'Yes, I prefer New', exact: true });
  const down = page.getByRole('button', { name: 'No, I prefer Classic', exact: true });
  const retry = page.getByRole('button', { name: 'Try again', exact: true });
  await expect(page.getByRole('status')).toContainText('temporarily unavailable');
  await expect(up).toBeDisabled();
  await expect(down).toBeDisabled();
  await expect(retry).toBeVisible();
  await expectNoPublicCounts(page);
  expect(posts).toEqual([]);

  available = true;
  await retry.click();
  await expect(up).toBeEnabled();
  await expect(down).toHaveAttribute('aria-pressed', 'true');
  expect(state.counts).toEqual({ up: 17, down: 8 });
  await expectNoPublicCounts(page);
  await up.click();
  await expect(page.getByRole('status')).toContainText('could not be saved');
  await expect(up).toHaveAttribute('aria-pressed', 'false');
  await expect(down).toHaveAttribute('aria-pressed', 'true');
  expect(state.counts).toEqual({ up: 17, down: 8 });
  await expectNoPublicCounts(page);
  await expect(retry).toBeVisible();

  failSave = false;
  await retry.click();
  await expect(up).toBeEnabled();
  expect(posts).toEqual(['up']);
  await up.click();
  await expect(up).toHaveAttribute('aria-pressed', 'true');
  await expect(down).toHaveAttribute('aria-pressed', 'false');
  expect(state.counts).toEqual({ up: 18, down: 7 });
  await expectNoPublicCounts(page);
  await expect(page.getByRole('status')).toContainText('your vote was saved');
  expect(posts).toEqual(['up', 'up']);
});

test('Classic layouts remain readable on representative routes and expanded Sources', async ({ context, page }) => {
  await setDesignCookie(context, 'classic');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const route of classicRoutes) {
    await test.step(route.name, async () => {
      await page.goto(route.path);
      await expect(page.locator('html')).toHaveAttribute('data-design', 'classic');
      await expect(page.locator('main h1')).toHaveText(route.heading);
      await expect(page.locator('main h1')).toHaveCount(1);
      await page.evaluate(() => document.fonts.ready);
      await noClipping(page);
      await expect(page).toHaveScreenshot(`classic-${route.name}.png`, { fullPage: route.fullPage ?? false });
      if (route.name === 'sources') {
        await page.locator('.provenance-group summary').first().click();
        await noClipping(page);
        await page.evaluate(() => scrollTo(0, 0));
        await expect(page).toHaveScreenshot('classic-sources-expanded.png', { fullPage: true });
      }
    });
  }
  expect(errors).toEqual([]);
});

test('both theme menus fit a 320px viewport with usable touch targets', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes('mobile'), 'The 320px edge is covered once per color scheme.');
  await page.setViewportSize({ width: 320, height: 568 });
  await mockVotes(page);
  await page.goto('/');
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'Yes, I prefer New', exact: true })).toBeEnabled();
  await expectNoPublicCounts(page);
  for (const design of ['New', 'Classic'] as const) {
    await selectDesign(page, design);
    await noClipping(page);
    const panel = await page.locator('#theme-menu-panel').boundingBox();
    expect(panel!.y).toBeGreaterThanOrEqual(0);
    expect(panel!.y + panel!.height).toBeLessThanOrEqual(568);
    for (const selector of ['.design-toggle', '.design-option', '.theme-vote-actions button']) {
      for (const target of await page.locator(selector).all()) {
        const bounds = await target.boundingBox();
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
        expect(bounds!.width).toBeGreaterThanOrEqual(selector === '.design-toggle' ? 40 : 44);
      }
    }
    await expect(page).toHaveScreenshot(`${design.toLowerCase()}-theme-menu-320.png`);
  }
});
