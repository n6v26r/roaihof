import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

// Render the editable vector banner at its exact Open Graph dimensions.
const browser = await chromium.launch(process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH }
  : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(new URL('../public/og-ledger.svg', import.meta.url).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: fileURLToPath(new URL('../public/og-ledger.png', import.meta.url)) });
} finally {
  await browser.close();
}
