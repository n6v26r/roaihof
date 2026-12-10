import { expect, test, type Page } from '@playwright/test';

const designs = ['ledger'] as const;
const routes = [
  { name: 'home', path: '/', heading: 'Romanian AI Hall Of Fame', full: true },
  { name: 'people', path: '/rankings/people', heading: 'People ranking' },
  { name: 'schools', path: '/rankings/schools', heading: 'Schools ranking' },
  { name: 'counties', path: '/rankings/counties', heading: 'County ranking' },
  { name: 'person', path: '/people/dedu-razvan-matei', heading: 'Dedu Răzvan-Matei', full: true },
  { name: 'school', path: '/schools/school-colegiul-national-de-informatica-tudor-vianu', heading: 'Colegiul Național de Informatică "Tudor Vianu"' },
  { name: 'county', path: '/counties/bucuresti', heading: 'București' },
  { name: 'contest', path: '/contests/onia', heading: 'ONIA', full: true },
  { name: 'national', path: '/scoreboards/onia-2026-ix-x', heading: 'ONIA 2026 · IX-X' },
  { name: 'lot', path: '/scoreboards/roai-2026-lot', heading: 'ROAI 2026 · Lot' },
  { name: 'international', path: '/scoreboards/ioai-2026-individual', heading: 'IOAI 2026 · Individual' },
  { name: 'sources', path: '/sources', heading: 'Sources', full: true },
  { name: 'not-found', path: '/404', heading: 'Not found' }
];

async function open(page: Page, path: string, design: string) {
  await page.goto(`${path}?design=${design}`);
  await expect(page.locator('html')).toHaveAttribute('data-design', design);
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function noOverflow(page: Page) {
  const issues = await page.evaluate(() => {
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      problems.push(`page ${document.documentElement.scrollWidth}px > viewport ${window.innerWidth}px`);
    }
    for (const element of document.querySelectorAll<HTMLElement>('h1, .field, .summary-card, .site-nav, .stat-card, .provenance-group[open], .provenance-bundle')) {
      if (!element.checkVisibility()) continue;
      const rect = element.getBoundingClientRect();
      if (rect.left < -1 || rect.right > window.innerWidth + 1) problems.push(`${element.className || element.tagName} outside viewport`);
      if (element.scrollWidth > element.clientWidth + 2) problems.push(`${element.className || element.tagName} clips content`);
    }
    if (window.innerWidth <= 1000) {
      for (const element of document.querySelectorAll<HTMLElement>('.table-shell')) {
        if (element.scrollWidth > element.clientWidth + 1) problems.push('mobile table overflows');
      }
      for (const row of document.querySelectorAll('.results-table tbody tr')) {
        for (const [left, right] of [['place', 'score'], ['outcome', 'medal']]) {
          const a = row.querySelector(`.result-${left}-cell`)?.getBoundingClientRect();
          const b = row.querySelector(`.result-${right}-cell`)?.getBoundingClientRect();
          if (a && b && Math.abs(a.top + a.height / 2 - b.top - b.height / 2) > 2) {
            problems.push(`mobile ${left}/${right} pair splits across lines`);
          }
        }
      }
    }
    return problems;
  });
  expect(issues).toEqual([]);
}

async function checkRestingLinks(page: Page) {
  const issues = await page.evaluate(() => {
    const text = getComputedStyle(document.documentElement).color;
    return Array.from(document.querySelectorAll('a'))
      .filter(link => link.checkVisibility() && !link.matches(':hover, :focus-visible'))
      .filter(link => {
        const label = link.closest('.username-pill')?.querySelector('.username-pill-label');
        return getComputedStyle(link).color !== (label ? getComputedStyle(label).color : text);
      })
      .map(link => `${link.className || link.textContent?.trim()}: ${getComputedStyle(link).color}`);
  });
  expect(issues, 'Unhovered links use neutral text; profile handles match their label').toEqual([]);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  (page as Page & { frontendErrors: string[] }).frontendErrors = errors;
});

test.afterEach(async ({ page }) => {
  expect((page as Page & { frontendErrors: string[] }).frontendErrors).toEqual([]);
});

for (const design of designs) {
  test(`${design}: all route layouts`, async ({ page }) => {
    for (const route of routes) {
      await test.step(route.name, async () => {
        await open(page, route.path, design);
        await expect(page.locator('main h1')).toHaveText(route.heading);
        await noOverflow(page);
        await checkRestingLinks(page);
        if (route.name === 'home' && design === 'ledger' && page.viewportSize()!.width >= 1280) {
          const title = await page.locator('h1').evaluate(element => ({ height: element.getBoundingClientRect().height, lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight) }));
          expect(title.height).toBeLessThanOrEqual(title.lineHeight + 1);
        }
        if (await page.locator('.page-trail a').count()) {
          const trail = await page.locator('.page-trail a').evaluate(element => {
            const icon = element.querySelector('svg')!.getBoundingClientRect();
            const label = element.querySelector('span')!.getBoundingClientRect();
            return { gap: label.left - icon.right, centerDifference: Math.abs(icon.top + icon.height / 2 - label.top - label.height / 2), height: element.getBoundingClientRect().height };
          });
          expect(trail.gap).toBeGreaterThanOrEqual(8);
          expect(trail.centerDifference).toBeLessThanOrEqual(1);
          expect(trail.height).toBeGreaterThanOrEqual(44);
        }
        if (await page.locator('.data-table:visible').count()) {
          await expect(page.getByRole('columnheader').first()).toBeAttached();
        }
        if (route.name === 'people' || route.name === 'person') {
          const colors = await page.locator(route.name === 'people' ? '.medal-stack b' : '.stat-card[data-medal] dd').evaluateAll(elements => elements.slice(0, 3).map(element => getComputedStyle(element).color));
          expect(new Set(colors).size).toBe(3);
          if (route.name === 'people') {
            const dots = await page.locator('.medal-stack b').evaluateAll(elements => elements.slice(0, 3).map(element => ({
              background: getComputedStyle(element).backgroundColor,
              border: getComputedStyle(element).borderBottomWidth,
              dot: getComputedStyle(element, '::before').width
            })));
            expect(dots).toEqual(Array(3).fill({ background: 'rgba(0, 0, 0, 0)', border: '0px', dot: '4px' }));
          }
        }
        await expect(page).toHaveScreenshot(`${design}-${route.name}.png`, { fullPage: route.full ?? false });
        if (route.name === 'sources') {
          await page.locator('.provenance-group summary').first().click();
          await noOverflow(page);
          // Full-page captures must start at the origin so offscreen fixed UI stays offscreen.
          await page.evaluate(() => window.scrollTo(0, 0));
          await expect(page).toHaveScreenshot(`${design}-sources-expanded.png`, { fullPage: true });
        }
      });
    }
  });

  test(`${design}: workflows and filtered states`, async ({ page }) => {
    await open(page, '/rankings/people', design);
    const accent = await page.evaluate(() => {
      const sample = document.createElement('span');
      sample.style.color = 'var(--lavender)';
      document.body.append(sample);
      const color = getComputedStyle(sample).color;
      sample.remove();
      return color;
    });
    const firstLink = page.locator('.table-link').first();
    await firstLink.hover();
    await expect(firstLink).toHaveCSS('color', accent);
    await firstLink.focus();
    await expect(firstLink).toHaveCSS('outline-color', accent);
    const originalCount = await page.locator('tbody tr').count();
    const dedu = page.locator('tbody tr').filter({ hasText: 'Dedu Răzvan-Matei' });
    const originalRank = await dedu.locator('.rank-cell').innerText();
    await page.getByRole('searchbox').fill('razv');
    await expect(page.locator('.field-search')).toHaveCSS('border-bottom-color', accent);
    await expect(dedu).toBeVisible();
    await expect(dedu.locator('.rank-cell')).toHaveText(originalRank);
    await noOverflow(page);
    await expect(page).toHaveScreenshot(`${design}-search.png`);
    await page.getByRole('searchbox').fill('no-such-person-zzzz');
    await expect(page.locator('.empty-state')).toBeVisible();
    await expect(page).toHaveScreenshot(`${design}-empty-search.png`);
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await expect(page.locator('tbody tr')).toHaveCount(originalCount);
    await page.getByRole('combobox', { name: 'Competition', exact: true }).selectOption('ROAI');
    await page.getByRole('combobox', { name: 'Stage', exact: true }).selectOption('lot');
    await expect(page.locator('tbody tr').first()).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters' }).click();

    await dedu.locator('a').first().click();
    await expect(page.locator('main h1')).toHaveText('Dedu Răzvan-Matei');
    await expect(page.locator('#main-content')).toBeFocused();
    await expect(page.locator('.site-nav a[aria-current]')).toHaveAttribute('href', '/rankings/people');
    await expect(page.locator('.result-groups > section > h2')).toHaveText(['Națională', 'Baraj', 'Lot', 'Internațional']);
    await page.goBack();
    await expect(page.locator('main h1')).toHaveText('People ranking');

    await open(page, '/counties/bucuresti', design);
    const block = page.locator('.entity-detail-block').first();
    await expect(block.locator('tbody tr')).toHaveCount(3);
    const expand = block.getByRole('button');
    await expand.click();
    await expect(expand).toHaveAttribute('aria-expanded', 'true');
    expect(await block.locator('tbody tr').count()).toBeGreaterThan(3);
    await expand.click();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(block.locator('tbody tr')).toHaveCount(3);

    await open(page, '/contests/roai', design);
    await page.locator('a[href="/scoreboards/roai-2026-lot"]').click();
    await expect(page.locator('main h1')).toHaveText('ROAI 2026 · Lot');
    await expect(page.locator('.lot-detail-stack').first()).toBeVisible();
    await expect(page.locator('.result-source-cell')).toHaveCount(0);
    await page.locator('.page-trail a').click();
    await expect(page.locator('main h1')).toHaveText('ROAI');
    await expect(page.locator('html')).toHaveAttribute('data-design', design);

    await open(page, '/scoreboards/onia-2026-clasa-8', design);
    await expect(page.locator('.result-guest').first()).toHaveText('GUEST');
    await noOverflow(page);
    await expect(page).toHaveScreenshot(`${design}-guests.png`);
  });

  test(`${design}: edge widths`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.includes('mobile'), 'Covered once per theme on desktop browser.');
    for (const width of [320, 761, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of routes.filter(route => ['home', 'school', 'lot', 'sources', 'people'].includes(route.name))) {
        await open(page, route.path, design);
        await noOverflow(page);
        if (route.name === 'sources') {
          await page.locator('.provenance-group summary').first().click();
          await noOverflow(page);
        }
      }
    }
  });
}

test('theme toggle, system preference, legacy migration and exact palettes', async ({ page }, testInfo) => {
  await open(page, '/', 'ledger');
  const initialTheme = testInfo.project.name.startsWith('latte') ? 'latte' : 'mocha';
  await expect(page.locator('html')).toHaveAttribute('data-theme', initialTheme);
  await expect(page.locator('input[name=design]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Change theme' })).toBeVisible();

  const palettes = {
    mocha: ['f5e0dc','f2cdcd','f5c2e7','cba6f7','f38ba8','eba0ac','fab387','f9e2af','a6e3a1','94e2d5','89dceb','74c7ec','89b4fa','b4befe','cdd6f4','bac2de','a6adc8','9399b2','7f849c','6c7086','585b70','45475a','313244','1e1e2e','181825','11111b'],
    latte: ['dc8a78','dd7878','ea76cb','8839ef','d20f39','e64553','fe640b','df8e1d','40a02b','179299','04a5e5','209fb5','1e66f5','7287fd','4c4f69','5c5f77','6c6f85','7c7f93','8c8fa1','9ca0b0','acb0be','bcc0cc','ccd0da','eff1f5','e6e9ef','dce0e8']
  };
  const names = ['rosewater','flamingo','pink','mauve','red','maroon','peach','yellow','green','teal','sky','sapphire','blue','lavender','text','subtext1','subtext0','overlay2','overlay1','overlay0','surface2','surface1','surface0','base','mantle','crust'];
  for (const design of designs) {
    await open(page, '/', design);
    for (const [legacy, theme] of [['dark', 'mocha'], ['light', 'latte']] as const) {
      await page.evaluate(value => localStorage.setItem('roaihof-theme', value), legacy);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const actual = await page.evaluate(keys => {
        const style = getComputedStyle(document.documentElement);
        return keys.map(key => style.getPropertyValue(`--${key}`).trim());
      }, names);
      expect(actual).toEqual(palettes[theme].map(value => `#${value}`));
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe(`#${palettes[theme][13]}`);
      const scheme = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return [style.colorScheme, style.getPropertyValue('--inverted-text').trim()];
      });
      expect(scheme).toEqual(theme === 'mocha' ? ['dark', '#11111b'] : ['light', '#eff1f5']);
      await page.getByRole('button', { name: 'Switch Mocha / Latte' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'latte' ? 'mocha' : 'latte');
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'latte' ? 'mocha' : 'latte');
    }
  }
  await page.evaluate(() => localStorage.removeItem('roaihof-theme'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'system');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'mocha');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'latte');
});

test('keyboard skip and theme toggle', async ({ page }) => {
  await open(page, '/', 'ledger');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page).toHaveScreenshot('keyboard-skip.png');
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  const initialTheme = await page.locator('html').getAttribute('data-theme');
  const toggle = page.getByRole('button', { name: 'Switch Mocha / Latte' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', initialTheme === 'mocha' ? 'latte' : 'mocha');
  await expect(toggle).toBeFocused();
});
