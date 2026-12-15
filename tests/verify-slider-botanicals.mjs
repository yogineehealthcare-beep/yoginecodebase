import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE_URL = 'http://localhost:5173';
const SHOT_DIR = resolve(
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/premium-ui-refinement',
);
mkdirSync(SHOT_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

const VIEWPORTS = [
  { name: 'mobile-320', width: 320, height: 700, isMobile: true, expectedBotCols: 1 },
  { name: 'mobile-360', width: 360, height: 800, isMobile: true, expectedBotCols: 2 },
  { name: 'mobile-390', width: 390, height: 844, isMobile: true, expectedBotCols: 2 },
  { name: 'mobile-430', width: 430, height: 932, isMobile: true, expectedBotCols: 2 },
  { name: 'desktop-1366', width: 1366, height: 768, isMobile: false, expectedBotCols: 2 },
  { name: 'desktop-1440', width: 1440, height: 900, isMobile: false, expectedBotCols: 2 },
  { name: 'desktop-1920', width: 1920, height: 1080, isMobile: false, expectedBotCols: 2 },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });

try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.isMobile,
    });
    const page = await context.newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForSelector('.hero-controls-bar');
    await page.waitForSelector('.homepage-product-grid .product-card');
    await page.waitForSelector('.botanicals-grid .ingredient-card');

    const metrics = await page.evaluate(() => {
      const hero = document.querySelector('.hero');
      const controls = document.querySelector('.hero-controls-bar');
      const dots = Array.from(document.querySelectorAll('.hero-controls-bar .slider-dot'));
      const ctrlBtns = Array.from(document.querySelectorAll('.hero-controls-bar .hero-ctrl-btn'));
      const visibleCtrlBtns = ctrlBtns.filter((el) => getComputedStyle(el).display !== 'none').length;

      const firstCard = document.querySelector('.homepage-product-grid .product-card');
      const cardImg = firstCard?.querySelector('.product-image img');
      const cardBadge = firstCard?.querySelector('.product-ribbon');
      const variantText = firstCard?.querySelector('.product-variant-text')?.textContent?.trim() ?? '';
      const cardBtns = firstCard ? Array.from(firstCard.querySelectorAll('.product-card-actions button')) : [];

      const productNumbers = document.querySelectorAll('.product-number').length;
      const productArrows = document.querySelectorAll('.product-arrow').length;

      const botanicalSection = document.querySelector('.botanicals-section');
      const botCards = Array.from(document.querySelectorAll('.botanicals-grid .ingredient-card'));
      const iconEls = Array.from(document.querySelectorAll('.ingredient-card-icon'));

      const heroRect = hero?.getBoundingClientRect();
      const ctrlRect = controls?.getBoundingClientRect();
      const imgRect = cardImg?.getBoundingClientRect();
      const badgeRect = cardBadge?.getBoundingClientRect();
      const cardRect = firstCard?.getBoundingClientRect();
      const buyRect = cardBtns[0]?.getBoundingClientRect();
      const cartRect = cardBtns[1]?.getBoundingClientRect();

      const botRects = botCards.slice(0, 4).map((el) => {
        const r = el.getBoundingClientRect();
        const p = el.querySelector('p');
        return {
          top: Math.round(r.top),
          left: Math.round(r.left),
          right: Math.round(r.right),
          width: Math.round(r.width),
          height: Math.round(r.height),
          textTrimmed: p ? p.scrollHeight > p.clientHeight + 2 : false,
        };
      });

      const iconSizes = iconEls.slice(0, 4).map((el) => Math.round(el.getBoundingClientRect().width));
      const brandLogo = document.querySelector('.mb-brand-logo');
      const logoRect = brandLogo?.getBoundingClientRect();

      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        heroBottom: Math.round(heroRect?.bottom ?? 0),
        ctrlTop: Math.round(ctrlRect?.top ?? 0),
        ctrlHeight: Math.round(ctrlRect?.height ?? 0),
        ctrlInsideHero: controls ? hero?.contains(controls) : false,
        dotsCount: dots.length,
        visibleCtrlBtns,
        productNumbers,
        productArrows,
        variantText,
        badgeAboveImage: badgeRect && imgRect ? badgeRect.bottom <= imgRect.top + 2 : true,
        firstBtnBuy: cardBtns[0]?.textContent?.includes('Buy Now') ?? false,
        secondBtnCart: cardBtns[1]?.textContent?.includes('Add to Cart') ?? false,
        cardTop: Math.round(cardRect?.top ?? 0),
        buyBottom: Math.round(buyRect?.bottom ?? 0),
        cartBottom: Math.round(cartRect?.bottom ?? 0),
        botCount: botCards.length,
        iconCount: iconEls.length,
        iconSizes,
        botRects,
        botSectionHeight: Math.round(botanicalSection?.getBoundingClientRect().height ?? 0),
        alignLeftDelta: Math.abs((heroRect?.left ?? 0) - (logoRect?.left ?? 0)),
      };
    });

    console.log(vp.name, JSON.stringify(metrics));

    assert(!metrics.overflowX, `${vp.name}: horizontal overflow detected`);
    assert(metrics.productNumbers === 0, `${vp.name}: product numbering still present`);
    assert(metrics.productArrows === 0, `${vp.name}: overlapping .product-arrow still present`);
    assert(metrics.badgeAboveImage, `${vp.name}: badge overlaps product image packaging`);
    assert(metrics.variantText.length > 0, `${vp.name}: variant/size label missing on product card`);
    assert(metrics.iconCount === metrics.botCount, `${vp.name}: botanical icons missing (${metrics.iconCount} != ${metrics.botCount})`);
    assert(metrics.iconSizes.every((s) => s >= 24 && s <= 36), `${vp.name}: botanical icon size unexpected (${metrics.iconSizes})`);
    assert(!metrics.ctrlInsideHero, `${vp.name}: banner controls still inside .hero`);
    assert(metrics.ctrlTop >= metrics.heroBottom, `${vp.name}: banner controls overlap hero`);
    assert(metrics.ctrlHeight <= 24, `${vp.name}: banner controls bar too tall (${metrics.ctrlHeight}px)`);
    if (vp.isMobile) {
      assert(metrics.visibleCtrlBtns === 0, `${vp.name}: expected pure pagination dots on mobile without extra control buttons`);
      assert(metrics.cartBottom <= vp.height, `${vp.name}: mobile first card CTAs below fold (${metrics.cartBottom} > ${vp.height})`);
    } else {
      assert(metrics.cardTop < vp.height - 60, `${vp.name}: desktop first product card not visible above fold`);
      assert(metrics.alignLeftDelta <= 2, `${vp.name}: desktop alignment delta ${metrics.alignLeftDelta}px`);
    }
    assert(metrics.firstBtnBuy && metrics.secondBtnCart, `${vp.name}: Buy Now -> Add to Cart priority failed`);

    if (vp.expectedBotCols === 2) {
      assert(Math.abs(metrics.botRects[0].top - metrics.botRects[1].top) <= 2, `${vp.name}: botanicals not 2-col`);
    } else {
      assert(metrics.botRects[1].top > metrics.botRects[0].top + 20, `${vp.name}: botanicals not 1-col at 320px`);
    }
    assert(metrics.botRects.every((b) => !b.textTrimmed), `${vp.name}: botanical text clipped`);

    if (['mobile-320', 'mobile-390', 'desktop-1440'].includes(vp.name)) {
      await page.screenshot({ path: resolve(SHOT_DIR, `${vp.name}-home-top.png`) });
      await page.locator('.botanicals-section').scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      await page.screenshot({ path: resolve(SHOT_DIR, `${vp.name}-botanicals.png`) });
    }

    // Verify manual dot click on mobile and next/pause buttons on desktop
    await page.evaluate(() => window.scrollTo(0, 0));
    if (vp.isMobile) {
      const dot2 = page.locator('.hero-controls-bar .slider-dot').nth(1);
      await dot2.click();
      await page.waitForTimeout(100);
      assert((await dot2.getAttribute('aria-selected')) === 'true', `${vp.name}: clicking dot 2 did not select slide 2`);
    } else if (vp.name === 'desktop-1440') {
      await page.getByRole('button', { name: 'Next hero slide' }).click();
      await page.waitForTimeout(100);
      const active2 = await page.locator('.hero-controls-bar .slider-dot').nth(1).getAttribute('aria-selected');
      assert(active2 === 'true', `${vp.name}: desktop Next hero slide failed`);
    }

    await context.close();
  }

  // Verify PDP gallery pagination dots below main image + zero overlapping arrows on mobile & desktop
  for (const pdpVp of [
    { name: 'pdp-mobile-390', width: 390, height: 844, isMobile: true },
    { name: 'pdp-desktop-1440', width: 1440, height: 900, isMobile: false },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: pdpVp.width, height: pdpVp.height }, hasTouch: pdpVp.isMobile });
    const p = await ctx.newPage();
    await p.goto(`${BASE_URL}/product/yoginee-bhringa-hair-oil-100ml`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.pdp-main-stage');

    const pdpMetrics = await p.evaluate(() => {
      const stage = document.querySelector('.pdp-main-stage');
      const dots = document.querySelector('.pdp-stage-dots');
      const thumbArrows = Array.from(document.querySelectorAll('.pdp-thumb-arrow'));
      const sticky = document.querySelector('.pdp-mobile-sticky-bar');
      const stageRect = stage?.getBoundingClientRect();
      const dotsRect = dots?.getBoundingClientRect();
      const dotBtns = Array.from(document.querySelectorAll('.pdp-stage-dots .pdp-stage-dot'));
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        dotsInsideStage: dots ? stage?.contains(dots) : false,
        dotsBelowStage: dotsRect && stageRect ? dotsRect.top >= stageRect.bottom - 1 : true,
        dotsCount: dotBtns.length,
        arrowsInsideStage: thumbArrows.some((a) => stage?.contains(a)),
        stickyVisible: sticky ? getComputedStyle(sticky).display !== 'none' : false,
      };
    });
    console.log(pdpVp.name, JSON.stringify(pdpMetrics));

    assert(!pdpMetrics.overflowX, `${pdpVp.name}: horizontal overflow`);
    assert(!pdpMetrics.dotsInsideStage, `${pdpVp.name}: PDP dots still inside .pdp-main-stage`);
    assert(pdpMetrics.dotsBelowStage, `${pdpVp.name}: PDP dots not below stage`);
    assert(!pdpMetrics.arrowsInsideStage, `${pdpVp.name}: arrows overlaid inside stage`);
    if (pdpVp.isMobile) {
      assert(pdpMetrics.stickyVisible, `${pdpVp.name}: sticky bottom bar not visible`);
    }

    if (pdpMetrics.dotsCount > 1) {
      const dot2 = p.locator('.pdp-stage-dots .pdp-stage-dot').nth(1);
      await dot2.click();
      await p.waitForTimeout(100);
      assert((await dot2.getAttribute('aria-selected')) === 'true', `${pdpVp.name}: PDP dot 2 click failed`);
      await p.locator('.pdp-stage-dots .pdp-stage-dot').nth(0).click();
    }

    await p.screenshot({ path: resolve(SHOT_DIR, `${pdpVp.name}.png`) });
    await ctx.close();
  }

  console.log('ALL PREMIUM UI REFINEMENT CHECKS PASSED!');
} finally {
  await browser.close();
}
