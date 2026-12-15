import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/first-screen-and-reviews';

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];

  try {
    // 1. Mobile viewports: first product + BOTH Buy Now & Add to Cart visible WITHOUT scrolling
    for (const vp of [
      { name: 'mobile-320', width: 320, height: 700 },
      { name: 'mobile-360', width: 360, height: 800 },
      { name: 'mobile-390', width: 390, height: 844 },
      { name: 'mobile-430', width: 430, height: 932 },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[${vp.name}] ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !msg.text().includes('401') && !msg.text().includes('422')) {
          errors.push(`[${vp.name}] ${msg.text()}`);
        }
      });

      await page.goto(APP_URL, { waitUntil: 'networkidle' });
      const m = await page.evaluate((vh) => {
        const header = document.querySelector('.site-header');
        const hero = document.querySelector('.hero');
        const card = document.querySelector('#collection .product-card');
        const img = card?.querySelector('.product-image img');
        const buyBtn = card?.querySelector('.card-btn-buy');
        const cartBtn = card?.querySelector('.card-btn-cart');
        const buttons = Array.from(card?.querySelectorAll('.product-card-actions button') ?? []);

        const hr = header?.getBoundingClientRect();
        const heroR = hero?.getBoundingClientRect();
        const cr = card?.getBoundingClientRect();
        const buyR = buyBtn?.getBoundingClientRect();
        const cartR = cartBtn?.getBoundingClientRect();

        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          heroTop: heroR ? Math.round(heroR.top) : 0,
          headerBottom: hr ? Math.round(hr.bottom) : 0,
          heroHeight: heroR ? Math.round(heroR.height) : 0,
          cardTop: cr ? Math.round(cr.top) : 0,
          buyBottom: buyR ? Math.round(buyR.bottom) : 0,
          cartBottom: cartR ? Math.round(cartR.bottom) : 0,
          firstButtonIsBuy: buttons[0]?.classList.contains('card-btn-buy') ?? false,
          secondButtonIsCart: buttons[1]?.classList.contains('card-btn-cart') ?? false,
          imgFit: img ? getComputedStyle(img).objectFit : '',
          vh,
        };
      }, vp.height);

      console.log(`[${vp.name}]`, m);
      assert.strictEqual(m.overflow, false, `Horizontal overflow at ${vp.name}`);
      assert.ok(m.heroTop >= m.headerBottom - 1, `Header overlaps hero at ${vp.name}`);
      assert.strictEqual(m.firstButtonIsBuy, true, `BUY NOW must appear before ADD TO CART at ${vp.name}`);
      assert.strictEqual(m.secondButtonIsCart, true, `ADD TO CART must follow BUY NOW at ${vp.name}`);
      assert.ok(m.buyBottom <= vp.height, `BUY NOW button below initial mobile viewport (${m.buyBottom} > ${vp.height}) at ${vp.name}`);
      assert.ok(m.cartBottom <= vp.height, `ADD TO CART button below initial mobile viewport (${m.cartBottom} > ${vp.height}) at ${vp.name}`);
      assert.strictEqual(m.imgFit, 'contain', `Image object-fit must be contain at ${vp.name}`);

      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-home.png`), fullPage: false });
      await ctx.close();
    }

    // 2. Desktop alignment & non-overlapping navigation across 1280, 1366, 1440, 1600, 1920
    for (const vp of [
      { name: 'desktop-1280', width: 1280, height: 720 },
      { name: 'desktop-1366', width: 1366, height: 768 },
      { name: 'desktop-1440', width: 1440, height: 900 },
      { name: 'desktop-1600', width: 1600, height: 900 },
      { name: 'desktop-1920', width: 1920, height: 1080 },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[${vp.name}] ${e.message}`));

      await page.goto(APP_URL, { waitUntil: 'networkidle' });
      const d = await page.evaluate((vh) => {
        const topbar = document.querySelector('.mb-topbar-main');
        const hero = document.querySelector('.hero');
        const grid = document.querySelector('#collection .product-grid');
        const card = document.querySelector('#collection .product-card');
        const buttons = Array.from(card?.querySelectorAll('.product-card-actions button') ?? []);

        const tr = topbar?.getBoundingClientRect();
        const hr = hero?.getBoundingClientRect();
        const gr = grid?.getBoundingClientRect();
        const cr = card?.getBoundingClientRect();
        const topbarPadL = topbar ? parseFloat(getComputedStyle(topbar).paddingLeft) : 0;
        const topbarPadR = topbar ? parseFloat(getComputedStyle(topbar).paddingRight) : 0;

        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          headerContentLeft: tr ? Math.round(tr.left + topbarPadL) : 0,
          headerContentRight: tr ? Math.round(tr.right - topbarPadR) : 0,
          heroLeft: hr ? Math.round(hr.left) : 0,
          heroRight: hr ? Math.round(hr.right) : 0,
          gridLeft: gr ? Math.round(gr.left) : 0,
          gridRight: gr ? Math.round(gr.right) : 0,
          heroHeight: hr ? Math.round(hr.height) : 0,
          cardTop: cr ? Math.round(cr.top) : 0,
          cardVisibleAboveFold: cr ? cr.top < vh - 80 : false,
          firstButtonIsBuy: buttons[0]?.classList.contains('card-btn-buy') ?? false,
        };
      }, vp.height);

      console.log(`[${vp.name}]`, d);
      assert.strictEqual(d.overflow, false, `Overflow at ${vp.name}`);
      assert.ok(Math.abs(d.headerContentLeft - d.heroLeft) <= 2, `Left misalignment header vs hero at ${vp.name}: ${d.headerContentLeft} vs ${d.heroLeft}`);
      assert.ok(Math.abs(d.heroLeft - d.gridLeft) <= 2, `Left misalignment hero vs product grid at ${vp.name}: ${d.heroLeft} vs ${d.gridLeft}`);
      assert.ok(Math.abs(d.heroRight - d.gridRight) <= 2, `Right misalignment hero vs product grid at ${vp.name}: ${d.heroRight} vs ${d.gridRight}`);
      assert.strictEqual(d.cardVisibleAboveFold, true, `Product row not visible on initial screen at ${vp.name}`);
      assert.strictEqual(d.firstButtonIsBuy, true, `BUY NOW must appear first on desktop at ${vp.name}`);

      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-home.png`), fullPage: false });
      await ctx.close();
    }

    // 3. Button order consistency across All Products (/shop) & Search (/search?q=Bhringa)
    const listCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const listPage = await listCtx.newPage();
    for (const url of [`${APP_URL}/shop`, `${APP_URL}/shop?category=hair`, `${APP_URL}/search?q=Bhringa`]) {
      await listPage.goto(url, { waitUntil: 'networkidle' });
      const check = await listPage.evaluate(() => {
        const card = document.querySelector('.product-grid .product-card');
        const btns = Array.from(card?.querySelectorAll('.product-card-actions button') ?? []);
        return {
          cardTop: card ? Math.round(card.getBoundingClientRect().top) : -1,
          firstIsBuy: btns[0]?.classList.contains('card-btn-buy') ?? false,
          secondIsCart: btns[1]?.classList.contains('card-btn-cart') ?? false,
        };
      });
      assert.ok(check.cardTop > 0 && check.cardTop < 450, `Listing card too low on ${url}: ${check.cardTop}`);
      assert.strictEqual(check.firstIsBuy && check.secondIsCart, true, `Button hierarchy wrong on ${url}`);
    }
    await listCtx.close();

    // 4. Customer Reviews: Guest redirected to /login?redirect=... when clicking Write a Review
    const revCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const revPage = await revCtx.newPage();
    await revPage.goto(`${APP_URL}/product/yoginee-bhringa-hair-oil-100ml`, { waitUntil: 'networkidle' });
    await revPage.locator('#reviews button:has-text("Write a Review")').scrollIntoViewIfNeeded();
    await revPage.locator('#reviews button:has-text("Write a Review")').click();
    await revPage.waitForURL('**/login?redirect=*', { timeout: 8000 });
    assert.ok(revPage.url().includes('/login?redirect='), `Expected redirect param on login URL: ${revPage.url()}`);
    assert.ok(decodeURIComponent(revPage.url()).includes('writeReview=1'), 'Expected writeReview=1 preserved in redirect URL');
    await revCtx.close();

    assert.strictEqual(errors.length, 0, `Errors encountered:\n${errors.join('\n')}`);
    console.log('✅ All mobile first-screen BUY NOW, desktop container alignment & review auth redirect checks PASSED.');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
