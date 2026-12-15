import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/website-wide-visibility';

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];

  try {
    const viewports = [
      { name: 'desktop-1440', width: 1440, height: 900, mobile: false },
      { name: 'desktop-1366', width: 1366, height: 768, mobile: false },
      { name: 'mobile-390', width: 390, height: 844, mobile: true },
      { name: 'mobile-320', width: 320, height: 700, mobile: true },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[${vp.name}] ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !msg.text().includes('401') && !msg.text().includes('422')) {
          errors.push(`[${vp.name}] ${msg.text()}`);
        }
      });

      // 1. Homepage check: header stacking, compact desktop/mobile hero height, card visibility & doctor specialization
      await page.goto(APP_URL, { waitUntil: 'networkidle' });
      const homeMetrics = await page.evaluate((viewport) => {
        const header = document.querySelector('.site-header');
        const hero = document.querySelector('.hero');
        const card = document.querySelector('#collection .product-card');
        const cardImg = card?.querySelector('.product-image img');
        const docText = document.querySelector('#doctor-profile')?.textContent || '';

        const headerRect = header?.getBoundingClientRect();
        const heroRect = hero?.getBoundingClientRect();
        const cardRect = card?.getBoundingClientRect();

        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          headerPos: header ? getComputedStyle(header).position : '',
          headerBottom: headerRect ? Math.round(headerRect.bottom) : 0,
          heroTop: heroRect ? Math.round(heroRect.top) : 0,
          heroHeight: heroRect ? Math.round(heroRect.height) : 0,
          cardTop: cardRect ? Math.round(cardRect.top) : 0,
          cardVisibleInInitialView: cardRect ? cardRect.top < viewport.height : false,
          cardImgFit: cardImg ? getComputedStyle(cardImg).objectFit : '',
          hasSpecialization: docText.includes(
            'Specialist in Ayurvedic healthcare, with expertise in traditional Ayurvedic principles and holistic wellness.',
          ),
        };
      }, vp);

      console.log(`[home ${vp.name}]`, homeMetrics);
      assert.strictEqual(homeMetrics.overflow, false, `Horizontal overflow on home at ${vp.name}`);
      assert.strictEqual(homeMetrics.headerPos, 'relative', `Header must use non-overlapping relative flow at ${vp.name}`);
      assert.ok(homeMetrics.heroTop >= homeMetrics.headerBottom - 1, `Banner 1 overlaps header at ${vp.name}`);
      assert.strictEqual(homeMetrics.cardVisibleInInitialView, true, `First product card pushed below fold on home at ${vp.name}`);
      assert.strictEqual(homeMetrics.cardImgFit, 'contain', `Product image must use object-fit: contain at ${vp.name}`);
      assert.strictEqual(homeMetrics.hasSpecialization, true, `Doctor specialization text missing at ${vp.name}`);

      if (vp.mobile) {
        assert.ok(homeMetrics.heroHeight >= 258 && homeMetrics.heroHeight <= 322, `Mobile hero height unexpected: ${homeMetrics.heroHeight}`);
      } else {
        assert.ok(homeMetrics.heroHeight >= 380 && homeMetrics.heroHeight <= 515, `Desktop hero height must be balanced (390-510px), got ${homeMetrics.heroHeight}`);
      }

      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-home.png`), fullPage: false });

      // Scroll slightly and verify header stays out of Banner 1's space (never hides behind pinned bar)
      await page.evaluate(() => window.scrollTo(0, 90));
      await page.waitForTimeout(150);
      const scrollCheck = await page.evaluate(() => {
        const headerRect = document.querySelector('.site-header')?.getBoundingClientRect();
        const heroRect = document.querySelector('.hero')?.getBoundingClientRect();
        return {
          headerBottom: headerRect ? Math.round(headerRect.bottom) : 0,
          heroTop: heroRect ? Math.round(heroRect.top) : 0,
        };
      });
      assert.ok(scrollCheck.heroTop >= scrollCheck.headerBottom - 1, `Banner 1 slid underneath header on scroll at ${vp.name}`);

      if (vp.name === 'desktop-1440' || vp.name === 'mobile-390') {
        await page.locator('#doctor-profile').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-doctor.png`), fullPage: false });
      }

      // 2. All Products (/shop) visibility check
      await page.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
      const shopMetrics = await page.evaluate((vh) => {
        const card = document.querySelector('.product-grid .product-card');
        const addBtn = card?.querySelector('.card-btn-cart');
        const buyBtn = card?.querySelector('.card-btn-buy');
        const cr = card?.getBoundingClientRect();
        const br = buyBtn?.getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          cardTop: cr ? Math.round(cr.top) : -1,
          buyBtnBottom: br ? Math.round(br.bottom) : -1,
          cardVisibleAboveFold: cr ? cr.top < vh * 0.72 : false,
          hasAddToCart: Boolean(addBtn),
          hasBuyNow: Boolean(buyBtn),
        };
      }, vp.height);
      console.log(`[shop ${vp.name}]`, shopMetrics);
      assert.strictEqual(shopMetrics.overflow, false, `Horizontal overflow on /shop at ${vp.name}`);
      assert.strictEqual(shopMetrics.cardVisibleAboveFold, true, `/shop cards pushed too low at ${vp.name}: top=${shopMetrics.cardTop}`);
      assert.strictEqual(shopMetrics.hasAddToCart && shopMetrics.hasBuyNow, true, `Card CTAs missing on /shop at ${vp.name}`);
      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-shop.png`), fullPage: false });

      // 3. Category filter (/shop?category=hair)
      await page.goto(`${APP_URL}/shop?category=hair`, { waitUntil: 'networkidle' });
      const catCardTop = await page.evaluate(() => {
        const cr = document.querySelector('.product-grid .product-card')?.getBoundingClientRect();
        return cr ? Math.round(cr.top) : -1;
      });
      assert.ok(catCardTop > 0 && catCardTop < vp.height * 0.72, `Category page card too low at ${vp.name}: ${catCardTop}`);

      // 4. Search results (/search?q=Bhringa)
      await page.goto(`${APP_URL}/search?q=Bhringa`, { waitUntil: 'networkidle' });
      const searchMetrics = await page.evaluate((vh) => {
        const cr = document.querySelector('.product-grid .product-card')?.getBoundingClientRect();
        return {
          cardTop: cr ? Math.round(cr.top) : -1,
          visible: cr ? cr.top < vh * 0.72 : false,
        };
      }, vp.height);
      assert.strictEqual(searchMetrics.visible, true, `Search result card pushed below fold at ${vp.name}: ${searchMetrics.cardTop}`);

      await ctx.close();
    }

    // 5. Interactive card Add to Cart & Buy Now -> Checkout flow from /shop
    const e2eCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const e2ePage = await e2eCtx.newPage();
    await e2ePage.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    await e2ePage.locator('.product-card .card-btn-cart').first().click();
    await e2ePage.waitForTimeout(700);
    const bagCountAfterAdd = await e2ePage.locator('.mb-bag-count').textContent();
    assert.ok(Number(bagCountAfterAdd?.trim() || '0') >= 1, `Cart count did not update after card Add to Cart: ${bagCountAfterAdd}`);

    await e2ePage.locator('.product-card .card-btn-buy').first().click();
    await e2ePage.waitForURL('**/checkout', { timeout: 10000 });
    await e2eCtx.close();

    assert.strictEqual(errors.length, 0, `Errors encountered:\n${errors.join('\n')}`);
    console.log('✅ All website-wide banner, header, listing, search & doctor specialization checks PASSED.');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
