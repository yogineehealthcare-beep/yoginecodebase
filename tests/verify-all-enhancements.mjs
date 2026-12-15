import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5173';
const SHOT_DIR = resolve(
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/final-enhancements',
);
mkdirSync(SHOT_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

const VIEWPORTS = [
  { name: 'mobile-320', width: 320, height: 700, isMobile: true },
  { name: 'mobile-360', width: 360, height: 800, isMobile: true },
  { name: 'mobile-390', width: 390, height: 844, isMobile: true },
  { name: 'mobile-430', width: 430, height: 932, isMobile: true },
  { name: 'desktop-1366', width: 1366, height: 768, isMobile: false },
  { name: 'desktop-1440', width: 1440, height: 900, isMobile: false },
  { name: 'desktop-1920', width: 1920, height: 1080, isMobile: false },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });

try {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.isMobile });
    const page = await ctx.newPage();

    // 1. Check Homepage
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('.homepage-product-grid .product-card');
    await page.waitForSelector('.botanicals-grid .ingredient-card');

    const homeCheck = await page.evaluate(() => {
      const hero = document.querySelector('.hero');
      const ctrl = document.querySelector('.hero-controls-bar');
      const card = document.querySelector('.homepage-product-grid .product-card');
      const cardBtns = card ? Array.from(card.querySelectorAll('.product-card-actions button')) : [];
      const textEls = Array.from(
        document.querySelectorAll('.hero-copy h1, .hero-copy p, .product-card h3, .product-variant-text, .ingredient-card h4, .ingredient-card p, .doctor-card h3, .doctor-card p, .review-card p, .card-btn'),
      );
      const overflowingNodes = textEls.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && el.scrollWidth > el.clientWidth + 3;
      }).length;

      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        overflowingNodes,
        heroBottom: Math.round(hero?.getBoundingClientRect().bottom ?? 0),
        ctrlTop: Math.round(ctrl?.getBoundingClientRect().top ?? 0),
        cartBottom: Math.round(cardBtns[1]?.getBoundingClientRect().bottom ?? 0),
        buyFirst: cardBtns[0]?.textContent?.includes('Buy Now') ?? false,
      };
    });
    console.log(`${vp.name}-home`, JSON.stringify(homeCheck));
    assert(!homeCheck.overflowX, `${vp.name} home: horizontal overflow`);
    assert(homeCheck.overflowingNodes === 0, `${vp.name} home: ${homeCheck.overflowingNodes} clipped/overflowing text nodes`);
    assert(homeCheck.ctrlTop >= homeCheck.heroBottom, `${vp.name} home: slider controls overlap hero`);
    assert(homeCheck.buyFirst, `${vp.name} home: Buy Now not first`);
    if (vp.isMobile) {
      assert(homeCheck.cartBottom <= vp.height, `${vp.name} home: card CTAs cut off (${homeCheck.cartBottom} > ${vp.height})`);
    }
    if (['mobile-320', 'mobile-390', 'desktop-1440'].includes(vp.name)) {
      await page.screenshot({ path: resolve(SHOT_DIR, `${vp.name}-home.png`) });
    }

    // 2. Check All Products (/shop): SINGLE global search only, no duplicate .shop-tools form, cards high above fold
    await page.goto(`${BASE_URL}/shop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card');

    const shopCheck = await page.evaluate(() => {
      const searchInputs = Array.from(document.querySelectorAll('input[type="search"], input[placeholder*="Bhringa"], input[placeholder*="Find your ritual"]'))
        .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
      const duplicateShopForm = document.querySelectorAll('.shop-tools form').length;
      const firstCard = document.querySelector('.product-grid .product-card');
      const cardRect = firstCard?.getBoundingClientRect();
      const btns = firstCard ? Array.from(firstCard.querySelectorAll('.product-card-actions button')) : [];
      const cartBottom = Math.round(btns[1]?.getBoundingClientRect().bottom ?? 0);
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        visibleSearchCount: searchInputs.length,
        duplicateShopForm,
        cardTop: Math.round(cardRect?.top ?? 0),
        cartBottom,
        buyFirst: btns[0]?.textContent?.includes('Buy Now') ?? false,
      };
    });
    console.log(`${vp.name}-shop`, JSON.stringify(shopCheck));
    assert(!shopCheck.overflowX, `${vp.name} shop: horizontal overflow`);
    assert(shopCheck.duplicateShopForm === 0, `${vp.name} shop: duplicate .shop-tools search form still exists`);
    assert(shopCheck.visibleSearchCount === 1, `${vp.name} shop: expected 1 search input, got ${shopCheck.visibleSearchCount}`);
    assert(shopCheck.buyFirst, `${vp.name} shop: Buy Now not first`);
    assert(shopCheck.cardTop < (vp.isMobile ? 215 : 270), `${vp.name} shop: products pushed too far down (${shopCheck.cardTop})`);
    assert(shopCheck.cartBottom <= vp.height, `${vp.name} shop: card CTAs cut off (${shopCheck.cartBottom} > ${vp.height})`);
    if (['mobile-390', 'desktop-1440'].includes(vp.name)) {
      await page.screenshot({ path: resolve(SHOT_DIR, `${vp.name}-shop.png`) });
    }

    // 3. Check /search?q=Bhringa: SINGLE search input only
    await page.goto(`${BASE_URL}/search?q=Bhringa`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card');
    const searchCheck = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      visibleSearchCount: Array.from(document.querySelectorAll('input[type="search"], input[placeholder*="Bhringa"]'))
        .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).length,
    }));
    assert(!searchCheck.overflowX && searchCheck.visibleSearchCount === 1, `${vp.name} search page check failed`);

    await ctx.close();
  }

  // 4. Test PDP Multi-Image (2s auto-advance) & Video Gallery Slideshow cleanly
  const ctxGallery = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const gp = await ctxGallery.newPage();

  // Route product endpoint with ordered multi-media: [img1, img2, video1]
  await gp.route('**/api/v1/products/yoginee-bhringa-hair-oil-100ml', async (route) => {
    const resp = await route.fetch();
    const json = await resp.json();
    const img0 = json.data.images?.[0] || '/assets/products/yoginee-bhringa-hair-oil-primary.webp';
    const img1 = json.data.images?.[1] || '/assets/products/yoginee-bhringa-hair-oil-botanical.webp';
    json.data.mediaItems = [
      { id: 'test-img-1', type: 'image', url: img0, sortOrder: 0, isEnabled: true, isPrimary: true },
      { id: 'test-img-2', type: 'image', url: img1, sortOrder: 1, isEnabled: true, isPrimary: false },
      { id: 'test-vid-1', type: 'video', url: '/assets/banners/invalid-fallback-test.mp4', sortOrder: 2, isEnabled: true, isPrimary: false },
    ];
    json.data.images = [img0, img1];
    await route.fulfill({ response: resp, json });
  });

  await gp.goto(`${BASE_URL}/product/yoginee-bhringa-hair-oil-100ml`, { waitUntil: 'domcontentloaded' });
  await gp.waitForSelector('.pdp-stage-dots .pdp-stage-dot');

  const dot0 = gp.locator('.pdp-stage-dots .pdp-stage-dot').nth(0);
  const dot1 = gp.locator('.pdp-stage-dots .pdp-stage-dot').nth(1);
  const dot2 = gp.locator('.pdp-stage-dots .pdp-stage-dot').nth(2);

  assert((await dot0.getAttribute('aria-selected')) === 'true', 'PDP initial slide should be index 0');
  // Wait ~2.25s: should auto-advance from image 0 -> image 1 cleanly!
  await gp.waitForTimeout(2250);
  assert((await dot1.getAttribute('aria-selected')) === 'true', 'PDP image slideshow did not advance after 2s');

  // Test manual dot click pauses automatic slideshow cleanly without jumping away
  await dot0.click();
  assert((await dot0.getAttribute('aria-selected')) === 'true', 'Manual dot click did not switch to slide 0');
  await gp.waitForTimeout(2200);
  assert((await dot0.getAttribute('aria-selected')) === 'true', 'Slideshow jumped unexpectedly after customer manual selection');

  // Navigate to video slide & confirm error fallback UI is usable
  await dot2.click();
  await gp.waitForTimeout(200);
  await gp.screenshot({ path: resolve(SHOT_DIR, 'mobile-390-pdp-gallery.png') });
  await ctxGallery.close();

  console.log('ALL FINAL ENHANCEMENT CHECKS PASSED!');
} finally {
  await browser.close();
}
