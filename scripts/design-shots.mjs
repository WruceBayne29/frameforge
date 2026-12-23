// node compare.mjs <url> <outdir>  — design comparison shots at desktop + phone, both themes.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const theme of ['dark', 'light']) {
  for (const [name, viewport] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: name === 'phone' ? 2 : 1 });
    const page = await ctx.newPage();
    await page.addInitScript((t) => localStorage.setItem('frameforge-theme', t), theme);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('.viewer3d canvas');
    await page.waitForTimeout(800);
    await page.selectOption('.example-picker', 'building-frame').catch(() => {});
    await page.waitForTimeout(600);
    await page.mouse.move(2, 300);
    await page.screenshot({ path: join(out, `${name}-${theme}.png`) });
    await page.selectOption('.example-picker', 'plane-portal-frame').catch(() => {});
    await page.waitForTimeout(500);
    const t = page
      .locator('.panel .tabs button, .panel [role="tab"]', { hasText: 'Design' })
      .first();
    if (await t.isVisible().catch(() => false)) await t.click();
    await page.waitForTimeout(500);
    await page.mouse.move(2, 300);
    await page.screenshot({ path: join(out, `${name}-${theme}-design.png`) });
    await ctx.close();
  }
}
await browser.close();
console.log('done', out);
