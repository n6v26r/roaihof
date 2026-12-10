import { expect, test, type Locator, type Page } from '@playwright/test';

// Old preview URLs and stored preferences must always render the selected Ledger UI.
// A single-page screenshot cannot expose a storage-event feedback loop.
test.use({ reducedMotion: 'no-preference' });

async function watchForFlicker(page: Page) {
  return page.evaluate(async () => {
    let writes = 0;
    let changes = 0;
    const initial = document.documentElement.dataset.design;
    let previous = initial;
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'roaihof-design') writes++;
      return original.call(this, key, value);
    };
    const observer = new MutationObserver(() => {
      const current = document.documentElement.dataset.design;
      if (current !== previous) changes++;
      previous = current;
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-design'] });
    // Observe an interval of real rendering, including background-tab storage events.
    await new Promise(resolve => setTimeout(resolve, 750));
    observer.disconnect();
    Storage.prototype.setItem = original;
    return { writes, changes, initial, final: document.documentElement.dataset.design };
  });
}

test('legacy design tabs stay in Ledger while opening, navigating and reloading', async ({ context }) => {
  await context.addInitScript(() => {
    if (location.origin === 'null') return;
    localStorage.setItem('roaihof-design', 'studio');
    sessionStorage.setItem('roaihof-preview-design', 'terminal');
  });
  const pages: Page[] = [];
  const errors: string[] = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  for (const design of ['ledger', 'editorial', 'studio', 'terminal']) {
    const page = await context.newPage();
    pages.push(page);
    await page.goto(`/?design=${design}`);
    await expect(page.locator('html')).toHaveAttribute('data-design', 'ledger');
    await expect(page.locator('.directory-entities')).toBeVisible();
    await expect(page.locator('input[name=design]')).toHaveCount(0);
  }
  const initialTheme = await pages[0].locator('html').getAttribute('data-theme');
  const selectedTheme = initialTheme === 'mocha' ? 'latte' : 'mocha';
  await pages[0].getByRole('button', { name: 'Switch Mocha / Latte' }).click();
  for (const page of pages) {
    await expect(page.locator('html')).toHaveAttribute('data-theme', selectedTheme);
    await page.locator('.site-nav a[href="/rankings/people"]').click();
    await expect(page.locator('main h1')).toHaveText('People ranking');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-design', 'ledger');
    await page.getByRole('searchbox').fill('razv');
    await expect(page.locator('tbody .table-link').filter({ hasText: 'Dedu Răzvan-Matei' })).toBeVisible();
  }
  const ordinary = await context.newPage();
  await ordinary.goto('/sources');
  await expect(ordinary.locator('html')).toHaveAttribute('data-design', 'ledger');
  const probes = await Promise.all([...pages, ordinary].map(watchForFlicker));
  expect(probes.map(({ writes, changes }) => ({ writes, changes }))).toEqual(probes.map(() => ({ writes: 0, changes: 0 })));
  expect(errors).toEqual([]);
});

test('global search opens from keyboard and follows a result', async ({ page }) => {
  await page.goto('/?design=ledger');
  await page.keyboard.press('/');
  const dialog = page.getByRole('dialog', { name: 'Search the archive' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('searchbox')).toBeFocused();
  await dialog.getByRole('searchbox').fill('razv');
  await expect(page).toHaveScreenshot('global-search.png');
  await dialog.getByRole('link').filter({ hasText: 'Dedu Răzvan-Matei' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('main h1')).toHaveText('Dedu Răzvan-Matei');
  await expect(page.locator('#main-content')).toBeFocused();
  await page.getByRole('button', { name: 'Search site' }).click();
  await expect(dialog.getByRole('searchbox')).toHaveValue('');
  await dialog.getByRole('searchbox').fill('another query');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Search site' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Switch Mocha / Latte' })).toBeVisible();
});

test('Ledger search clears and returns focus to the input', async ({ page }) => {
  await page.goto('/?design=ledger');
  await page.getByRole('searchbox').fill('razv');
  await expect(page.locator('.ledger-home .universal-result').filter({ hasText: 'Dedu Răzvan-Matei' })).toBeVisible();
  await expect(page).toHaveScreenshot('ledger-home-search.png');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByRole('heading', { name: 'Browse the rankings' })).toBeVisible();

  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('goga');
  await expect(page.locator('.universal-result').first()).toBeVisible();
});

test('hover preserves dividers and usernames keep matching text and underline colors', async ({ page }) => {
  async function borders(link: Locator) {
    return link.evaluate(element => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return {
        borders: ['top', 'right', 'bottom', 'left'].map(side => Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 ? style.getPropertyValue(`border-${side}-color`) : null),
        width: box.width,
        height: box.height
      };
    });
  }
  async function unchangedDivider(link: Locator) {
    await link.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const before = await borders(link);
    await link.hover();
    expect(await borders(link)).toEqual(before);
  }
  await page.goto('/');
  await unchangedDivider(page.locator('.site-nav a[href="/rankings/counties"]'));
  await unchangedDivider(page.locator('.directory-competition').first());
  await unchangedDivider(page.locator('.directory-entry[href="/rankings/counties"]'));
  await expect(page).toHaveScreenshot('ledger-hover-counties.png');
  await page.goto('/contests/onia');
  await unchangedDivider(page.locator('.scoreboard-card').first());
  for (const person of ['burloi-emil-andrei', 'ilie-goga-radu']) {
    await page.goto(`/people/${person}`);
    await page.mouse.move(0, 0);
    const username = page.locator('.username-pill.mlcompete a').first();
    const labelColor = await page.locator('.username-pill.mlcompete .username-pill-label').evaluate(element => getComputedStyle(element).color);
    async function matchingUsername() {
      const colors = await username.evaluate(element => {
        const text = getComputedStyle(element);
        const label = element.closest('.username-pill')!.querySelector('.username-pill-label')!;
        return [text.color, text.textDecorationColor, getComputedStyle(label).color];
      });
      expect(colors).toEqual([labelColor, labelColor, labelColor]);
    }
    await matchingUsername();
    await username.hover();
    await matchingUsername();
    await username.focus();
    await page.mouse.move(0, 0);
    await matchingUsername();
  }
  await expect(page).toHaveScreenshot('ledger-username-focus.png');
});

test('short windows keep the theme toggle and profile statistics reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 320 });
  for (const design of ['ledger']) {
    await page.goto(`/?design=${design}`);
    const toggle = page.getByRole('button', { name: 'Switch Mocha / Latte' });
    await toggle.click();
    const button = await toggle.boundingBox();
    expect(button!.y).toBeGreaterThanOrEqual(0);
    expect(button!.y + button!.height).toBeLessThanOrEqual(320);
    await page.goto(`/schools/school-colegiul-national-de-informatica-tudor-vianu?design=${design}`);
    const lastStat = page.locator('.stat-card').last();
    await lastStat.evaluate(element => element.scrollIntoView({ block: 'center' }));
    const stat = await lastStat.boundingBox();
    expect(stat!.y).toBeGreaterThanOrEqual(70);
    expect(stat!.y + stat!.height).toBeLessThanOrEqual(320);
  }
});
