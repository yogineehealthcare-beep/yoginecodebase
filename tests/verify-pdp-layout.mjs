import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/pdp-enhancement';

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const consoleErrors = [];

  try {
    // Resolve genuine product URL first
    const probeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const probePage = await probeCtx.newPage();
    await probePage.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    const productPath = await probePage.locator('a.product-image').first().getAttribute('href');
    assert.ok(productPath, 'Expected a published product URL from /shop');
    await probeCtx.close();

    const fullProductUrl = `${APP_URL}${productPath}`;
    const viewports = [
      { name: 'desktop-1920', width: 1920, height: 1080, desktop: true },
      { name: 'desktop-1440', width: 1440, height: 900, desktop: true },
      { name: 'desktop-1366', width: 1366, height: 768, desktop: true },
      { name: 'desktop-1024', width: 1024, height: 768, desktop: true },
      { name: 'mobile-390', width: 390, height: 844, desktop: false, twoCol: false },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => consoleErrors.push(`[${vp.name}] ${e.message}`));

      await page.goto(fullProductUrl, { waitUntil: 'networkidle' });

      const metrics = await page.evaluate(() => {
        const gallery = document.querySelector('.pdp-gallery');
        const stage = document.querySelector('.pdp-main-stage');
        const info = document.querySelector('.pdp-info');
        const title = document.querySelector('.pdp-title');
        const cartBtn = document.querySelector('.pdp-btn-cart');
        const buyBtn = document.querySelector('.pdp-btn-buy');
        const mainImg = document.querySelector('.pdp-main-image');
        const descCard = document.querySelector('.pdp-description-card');
        const descBody = document.querySelector('.pdp-description-body');
        if (!gallery || !stage || !info || !title || !cartBtn || !buyBtn || !mainImg) {
          return { missing: true };
        }
        const gr = gallery.getBoundingClientRect();
        const sr = stage.getBoundingClientRect();
        const ir = info.getBoundingClientRect();
        const cr = cartBtn.getBoundingClientRect();
        const br = buyBtn.getBoundingClientRect();
        const tr = title.getBoundingClientRect();
        const dcr = descCard?.getBoundingClientRect();
        const titleLineHeight = parseFloat(getComputedStyle(title).lineHeight) || 34;

        return {
          missing: false,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          galleryLeft: Math.round(gr.left),
          galleryRight: Math.round(gr.right),
          stageHeight: Math.round(sr.height),
          stageBottom: Math.round(sr.bottom),
          infoLeft: Math.round(ir.left),
          titleHeight: Math.round(tr.height),
          titleSingleLine: tr.height <= titleLineHeight * 1.4,
          titleNotTruncated: title.scrollWidth <= title.clientWidth + 1,
          cartTop: Math.round(cr.top),
          cartBottom: Math.round(cr.bottom),
          buyTop: Math.round(br.top),
          buyBottom: Math.round(br.bottom),
          cartHeight: Math.round(cr.height),
          buyHeight: Math.round(br.height),
          cartWidth: Math.round(cr.width),
          buyWidth: Math.round(br.width),
          descCardTop: dcr ? Math.round(dcr.top) : -1,
          mainImgObjectFit: getComputedStyle(mainImg).objectFit,
          descHasCompactClass: descBody?.classList.contains('is-compact') ?? false,
        };
      });

      console.log(`[${vp.name}]`, metrics);
      assert.strictEqual(metrics.missing, false, `Missing PDP elements at ${vp.name}`);
      assert.strictEqual(metrics.overflow, false, `Horizontal overflow at ${vp.name}`);
      assert.strictEqual(metrics.mainImgObjectFit, 'contain', `Main image must use object-fit: contain at ${vp.name}`);

      if (vp.desktop || vp.twoCol) {
        assert.ok(
          metrics.infoLeft > metrics.galleryLeft + 100,
          `Two-column layout required at ${vp.name}: galleryLeft=${metrics.galleryLeft}, infoLeft=${metrics.infoLeft}`,
        );
      } else {
        assert.ok(
          Math.abs(metrics.infoLeft - metrics.galleryLeft) <= 4,
          `Stacked mobile layout expected at ${vp.name}`,
        );
      }

      if (vp.desktop) {
        assert.ok(metrics.titleSingleLine, `Desktop title should stay on one line at ${vp.name} (height=${metrics.titleHeight})`);
        assert.ok(metrics.titleNotTruncated, `Desktop title must not truncate with ellipsis at ${vp.name}`);
        assert.ok(
          metrics.stageBottom <= vp.height,
          `Complete main product gallery stage must fit inside initial viewport (${metrics.stageBottom} <= ${vp.height}) at ${vp.name}`,
        );
        assert.ok(
          metrics.cartBottom <= vp.height && metrics.buyBottom <= vp.height,
          `ADD TO CART (bottom=${metrics.cartBottom}) and BUY NOW (bottom=${metrics.buyBottom}) must fit above the fold (<= ${vp.height}) at ${vp.name}`,
        );
        if (metrics.descCardTop > 0) {
          assert.ok(
            metrics.descCardTop > metrics.buyBottom,
            `Detailed description card (top=${metrics.descCardTop}) must appear below purchase controls (bottom=${metrics.buyBottom}) at ${vp.name}`,
          );
        }
        if (vp.name === 'desktop-1440') {
          assert.ok(
            metrics.stageHeight >= 475 && metrics.stageHeight <= 545,
            `Gallery height at 900px viewport should be ~480-540px (got ${metrics.stageHeight}px)`,
          );
        }
      }

      // Verify ADD TO CART & BUY NOW sit horizontally side by side with equal height/width
      assert.ok(
        Math.abs(metrics.cartTop - metrics.buyTop) <= 2,
        `ADD TO CART (top=${metrics.cartTop}) and BUY NOW (top=${metrics.buyTop}) must be side by side at ${vp.name}`,
      );
      assert.ok(
        Math.abs(metrics.cartHeight - metrics.buyHeight) <= 2 &&
          Math.abs(metrics.cartWidth - metrics.buyWidth) <= 2,
        `Buttons must match height (${metrics.cartHeight}/${metrics.buyHeight}) & width (${metrics.cartWidth}/${metrics.buyWidth}) at ${vp.name}`,
      );

      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}.png`), fullPage: false });
      await ctx.close();
    }

    // 2. Functional interactions: thumbnails switching, See More / See Less, pincode check, qty, ADD TO CART & BUY NOW
    const fnCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const fnPage = await fnCtx.newPage();

    // Inject a 2nd real product image temporarily in API response to verify thumbnail switching cleanly
    await fnPage.route('**/api/v1/products/*', async (route) => {
      const resp = await route.fetch();
      const json = await resp.json();
      if (json?.data && Array.isArray(json.data.images) && json.data.images.length > 0) {
        json.data.images = [
          json.data.images[0],
          '/assets/products/yoginee-bhringa-hair-oil-botanical.webp',
        ];
      }
      await route.fulfill({ response: resp, json });
    });

    await fnPage.goto(fullProductUrl, { waitUntil: 'networkidle' });

    // Test thumbnail click switches main image src
    const thumbs = fnPage.locator('.pdp-thumb-btn');
    assert.strictEqual(await thumbs.count(), 2, 'Expected 2 thumbnails rendered');
    const srcBefore = await fnPage.locator('.pdp-main-image').getAttribute('src');
    await thumbs.nth(1).click();
    const srcAfter = await fnPage.locator('.pdp-main-image').getAttribute('src');
    assert.notStrictEqual(srcAfter, srcBefore, 'Clicking thumbnail 2 must change main image');
    assert.ok(srcAfter?.includes('yoginee-bhringa-hair-oil-botanical.webp'));

    // Test See More -> expands description inline on same page -> See Less collapses it
    const seeMoreBtn = fnPage.locator('.pdp-see-more-btn').first();
    assert.strictEqual(await seeMoreBtn.getAttribute('aria-expanded'), 'false');
    await seeMoreBtn.click();
    assert.strictEqual(await seeMoreBtn.getAttribute('aria-expanded'), 'true');
    assert.ok((await seeMoreBtn.innerText()).includes('See Less'));
    const bodyExpanded = await fnPage.locator('.pdp-description-body').evaluate((el) =>
      el.classList.contains('is-expanded'),
    );
    assert.strictEqual(bodyExpanded, true);
    await seeMoreBtn.click();
    assert.strictEqual(await seeMoreBtn.getAttribute('aria-expanded'), 'false');

    // Test pincode delivery check
    await fnPage.fill('input[aria-label="Delivery PIN code"]', '591237');
    await fnPage.click('.pdp-pincode-btn');
    await fnPage.waitForSelector('.pdp-delivery-verified', { timeout: 2000 });

    // Test quantity stepper (+) -> Add to Cart -> Buy Now checkout navigation
    await fnPage.click('button[aria-label="Increase quantity"]');
    assert.strictEqual(await fnPage.inputValue('input[aria-label="Quantity"]'), '2');

    await fnPage.click('.pdp-btn-cart');
    await fnPage.waitForSelector('.pdp-cart-status', { timeout: 3000 });
    await fnPage.waitForSelector('.pdp-btn-cart[aria-busy="false"]', { timeout: 5000 });
    const bagBadge = await fnPage.locator('.bag span').innerText();
    assert.strictEqual(bagBadge, '2', 'Header bag should reflect 2 items after ADD TO CART');

    await fnPage.screenshot({ path: path.join(SHOT_DIR, 'desktop-1440-interactive.png'), fullPage: false });

    await Promise.all([
      fnPage.waitForURL('**/checkout', { timeout: 6000 }),
      fnPage.click('.pdp-btn-buy'),
    ]);

    await fnCtx.close();
    assert.strictEqual(consoleErrors.length, 0, `Unexpected console/page errors: ${consoleErrors.join('; ')}`);
    console.log('\n✓ ALL DESKTOP & RESPONSIVE PRODUCT DETAIL PAGE CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('PDP Verification failed:', err);
  process.exit(1);
});
