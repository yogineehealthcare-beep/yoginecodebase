import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/homepage-botanicals-doctor';

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  try {
    for (const vp of [
      { name: 'carousel-320', width: 320, height: 700 },
      { name: 'carousel-390', width: 390, height: 844 },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();

      // Clone the real published product cleanly in-memory to verify 2+ card horizontal carousel layout
      await page.route('**/api/v1/products**', async (route) => {
        const res = await route.fetch();
        const json = await res.json();
        const first = (json.data || []).find((p) => !p.name.includes('[Demo Placeholder]'));
        if (first && (json.data || []).filter((p) => !p.name.includes('[Demo Placeholder]')).length < 3) {
          json.data = [
            first,
            {
              ...first,
              id: 'sim-2',
              slug: `${first.slug}-pack2`,
              name: 'Yoginee Bhringa Hair Oil Twin Pack',
              variants: (first.variants || []).map((v) => ({ ...v, id: 'sim-v2' })),
            },
            {
              ...first,
              id: 'sim-3',
              slug: `${first.slug}-refill`,
              name: 'Yoginee Herbal Scalp Serum',
              variants: (first.variants || []).map((v) => ({ ...v, id: 'sim-v3' })),
            },
          ];
        }
        await route.fulfill({ status: res.status(), contentType: 'application/json', body: JSON.stringify(json) });
      });

      await page.goto(APP_URL, { waitUntil: 'networkidle' });
      const metrics = await page.evaluate((vw) => {
        const grid = document.querySelector('#collection .homepage-product-grid');
        const cards = Array.from(document.querySelectorAll('#collection .homepage-product-grid > .product-card'));
        const r0 = cards[0]?.getBoundingClientRect();
        const r1 = cards[1]?.getBoundingClientRect();
        const r2 = cards[2]?.getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          cardCount: cards.length,
          sameRow: r0 && r1 ? Math.abs(r0.top - r1.top) <= 2 : false,
          bothFitViewport: r0 && r1 ? r0.left >= 0 && r1.right <= vw + 2 : false,
          thirdScrollsRight: r2 && r1 ? r2.left > vw - 10 : false,
          canScrollHorizontally: grid ? grid.scrollWidth > grid.clientWidth + 10 : false,
        };
      }, vp.width);

      console.log(`[${vp.name}]`, metrics);
      assert.strictEqual(metrics.overflow, false, `Page horizontal overflow at ${vp.name}`);
      assert.strictEqual(metrics.sameRow, true, `Cards 1 & 2 must be side-by-side at ${vp.name}`);
      assert.strictEqual(metrics.bothFitViewport, true, `2 complete cards must fit viewport cleanly at ${vp.name}`);
      assert.strictEqual(metrics.thirdScrollsRight, true, `3rd card must sit horizontally in carousel at ${vp.name}`);
      assert.strictEqual(metrics.canScrollHorizontally, true, `Carousel must be horizontally scrollable at ${vp.name}`);

      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}.png`), fullPage: false });
      await ctx.close();
    }
    console.log('✅ 2-card mobile horizontal carousel verified cleanly.');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('❌ Carousel check failed:', err);
  process.exit(1);
});
