import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.APP_URL || 'http://localhost:5173';
const OUT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/checkout-nav-auth';

fs.mkdirSync(OUT_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function run() {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
  });

  try {
    // 1. Mobile 390x844 checks: Homepage, ALL PRODUCTS -> link, Menu, Signup ordering, Guest Buy Now redirect
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    const mPage = await mobileCtx.newPage();

    const viewportsToCheck = [
      { width: 320, height: 640 },
      { width: 360, height: 800 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
    ];

    for (const vp of viewportsToCheck) {
      await mPage.setViewportSize(vp);
      await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await mPage.waitForSelector('.hero-all-products-link', { timeout: 10000 });
      await mPage.waitForSelector('#collection .product-card .card-btn-buy', { timeout: 10000 });

      const metrics = await mPage.evaluate(() => {
        const docEl = document.documentElement;
        const overflow = docEl.scrollWidth - docEl.clientWidth;
        const link = document.querySelector('.hero-all-products-link');
        const linkRect = link?.getBoundingClientRect();
        const dots = document.querySelector('.hero-controls-bar');
        const dotsRect = dots?.getBoundingClientRect();
        const firstCard = document.querySelector('#collection .product-card');
        const buyNow = firstCard?.querySelector('.card-btn-buy');
        const addCart = firstCard?.querySelector('.card-btn-cart');
        return {
          overflow,
          linkText: link?.textContent?.trim(),
          linkCenterDelta: linkRect
            ? Math.abs((linkRect.left + linkRect.right) / 2 - window.innerWidth / 2)
            : 999,
          linkBelowDots: dotsRect && linkRect ? linkRect.top >= dotsRect.bottom - 2 : true,
          buyNowBottom: buyNow?.getBoundingClientRect().bottom ?? 9999,
          addCartBottom: addCart?.getBoundingClientRect().bottom ?? 9999,
          vh: window.innerHeight,
        };
      });

      console.log(`Viewport ${vp.width}x${vp.height}:`, JSON.stringify(metrics));
      assert(metrics.overflow <= 1, `Horizontal overflow on ${vp.width}px: ${metrics.overflow}`);
      assert(
        metrics.linkText?.includes('ALL PRODUCTS'),
        `Missing ALL PRODUCTS text on ${vp.width}px`
      );
      assert(
        metrics.linkCenterDelta < 20,
        `ALL PRODUCTS link not centered on ${vp.width}px (delta=${metrics.linkCenterDelta})`
      );
      assert(metrics.linkBelowDots, `ALL PRODUCTS link not below slider controls on ${vp.width}px`);
      assert(
        metrics.buyNowBottom <= metrics.vh && metrics.addCartBottom <= metrics.vh,
        `First-screen CTAs pushed below fold on ${vp.width}x${vp.height}: buyNowBottom=${metrics.buyNowBottom}, addCartBottom=${metrics.addCartBottom}, vh=${metrics.vh}`
      );
    }

    await mPage.setViewportSize({ width: 390, height: 844 });
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-390-home.png') });

    // Click ALL PRODUCTS -> link
    await mPage.click('.hero-all-products-link');
    await mPage.waitForURL('**/shop', { timeout: 10000 });
    assert(mPage.url().endsWith('/shop'), `Expected /shop, got ${mPage.url()}`);

    // Mobile hamburger menu check
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    const menuBtn = mPage.locator('button.mobile-toggle[aria-label="Toggle navigation"]').first();
    await menuBtn.click();
    await mPage.waitForSelector('.mobile-nav', { timeout: 5000 });
    const mobileMenuLinks = await mPage.evaluate(() =>
      Array.from(document.querySelectorAll('.mobile-nav a, .mobile-nav button')).map((el) =>
        el.textContent?.trim()
      )
    );
    console.log('Mobile menu items:', JSON.stringify(mobileMenuLinks));
    assert(
      mobileMenuLinks.some((t) => /Login\s*\/\s*Sign Up/i.test(t || '')),
      'Mobile menu missing Login / Sign Up'
    );
    assert(
      !mobileMenuLinks.some((t) => /^Create account$/i.test(t || '')),
      'Mobile menu still contains redundant Create account link'
    );
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-390-menu.png') });

    // Close menu and test /signup order
    await mPage.goto(`${BASE_URL}/signup`, { waitUntil: 'networkidle' });
    await mPage.waitForSelector('button:has-text("Continue with Google")', { timeout: 10000 });
    const signupMetrics = await mPage.evaluate(() => {
      const googleBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Continue with Google')
      );
      const orEl = Array.from(document.querySelectorAll('span')).find(
        (s) => s.textContent?.trim() === 'OR'
      );
      const fullNameInput = document.querySelector('input[name="name"]');
      const gRect = googleBtn?.getBoundingClientRect();
      const oRect = orEl?.getBoundingClientRect();
      const fRect = fullNameInput?.getBoundingClientRect();
      return {
        gBottom: gRect?.bottom ?? 0,
        oTop: oRect?.top ?? 0,
        oBottom: oRect?.bottom ?? 0,
        fTop: fRect?.top ?? 0,
        orCenterDelta: oRect
          ? Math.abs((oRect.left + oRect.right) / 2 - window.innerWidth / 2)
          : 999,
      };
    });
    console.log('Signup layout metrics:', JSON.stringify(signupMetrics));
    assert(
      signupMetrics.gBottom > 0 &&
        signupMetrics.gBottom < signupMetrics.oTop &&
        signupMetrics.oBottom < signupMetrics.fTop,
      `Google button -> OR -> Form ordering wrong: ${JSON.stringify(signupMetrics)}`
    );
    assert(signupMetrics.orCenterDelta < 20, `OR separator not centered: ${signupMetrics.orCenterDelta}`);
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-390-signup.png') });

    // Guest Buy Now redirect check (Homepage & PDP)
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.waitForSelector('#collection .card-btn-buy', { timeout: 10000 });
    await mPage.locator('#collection .card-btn-buy').first().click();
    await mPage.waitForURL('**/login?redirect=*', { timeout: 10000 });
    const redirectUrl = mPage.url();
    console.log('Guest Buy Now redirect URL:', redirectUrl);
    assert(
      redirectUrl.includes('/login?redirect=') && redirectUrl.includes('buyNow%3D1'),
      `Expected /login?redirect=/checkout?buyNow=1..., got ${redirectUrl}`
    );

    // Sign in from the preserved redirect URL and verify seamless return to Checkout
    await mPage.fill('.auth-card input[type="email"], main input[type="email"]', 'demo@yogineehealthcare.com');
    await mPage.fill('.auth-card input[type="password"], main input[type="password"]', 'DemoCustomer123!');
    await mPage.click('.auth-card button[type="submit"], main button[type="submit"]');
    await mPage.waitForURL('**/checkout**', { timeout: 15000 });
    console.log('Post-login Checkout URL:', mPage.url());
    assert(mPage.url().includes('/checkout?buyNow=1'), `Did not preserve buyNow query: ${mPage.url()}`);
    await mobileCtx.close();

    // 2. Desktop 1366/1440/1920 checks + Authenticated Checkout Address Book check
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const dPage = await desktopCtx.newPage();

    for (const vp of [
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await dPage.setViewportSize(vp);
      await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      const dMetrics = await dPage.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        linkVisible: !!document.querySelector('.hero-all-products-link'),
      }));
      assert(dMetrics.overflow <= 1, `Desktop overflow on ${vp.width}: ${dMetrics.overflow}`);
      assert(dMetrics.linkVisible, `Missing ALL PRODUCTS link on desktop ${vp.width}`);
    }

    await dPage.setViewportSize({ width: 1440, height: 900 });
    await dPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await dPage.fill('.auth-card input[type="email"], main input[type="email"]', 'demo@yogineehealthcare.com');
    await dPage.fill('.auth-card input[type="password"], main input[type="password"]', 'DemoCustomer123!');
    await dPage.click('.auth-card button[type="submit"], main button[type="submit"]');
    await dPage.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });

    // Trigger Buy Now from Homepage on Desktop
    await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('#collection .card-btn-buy', { timeout: 10000 });
    await dPage.locator('#collection .card-btn-buy').first().click();
    await dPage.waitForURL('**/checkout?buyNow=1**', { timeout: 10000 });
    await dPage.waitForSelector('.chk-saved-list', { timeout: 10000 });

    const checkoutInfo = await dPage.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.chk-saved-btn')).map((c) =>
        c.textContent?.trim()
      );
      const addNewBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Add New Address')
      );
      const previewText = document.querySelector('.chk-addr-preview')?.textContent ?? '';
      return {
        cardCount: cards.length,
        cards,
        hasAddNew: !!addNewBtn,
        previewText,
      };
    });
    console.log('Desktop Checkout Address Book:', JSON.stringify(checkoutInfo));
    assert(
      checkoutInfo.cardCount >= 2,
      `Expected >=2 saved addresses (Shri Shailam + Office), got ${checkoutInfo.cardCount}`
    );
    assert(
      checkoutInfo.cards.some((t) => t?.includes('Shri Shailam') && t?.includes('Default')),
      'Missing default Shri Shailam saved address'
    );
    assert(
      checkoutInfo.cards.some((t) => t?.includes('Office') && t?.includes('Kolhapur')),
      'Missing Kolhapur Office saved address'
    );
    assert(checkoutInfo.hasAddNew, 'Missing + Add New Address button');

    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop-1440-checkout.png') });

    // Click + Add New Address and verify Name + Mobile are prefilled and editable
    await dPage.click('button:has-text("Add New Address")');
    await dPage.waitForSelector('input[name="name"]', { timeout: 5000 });
    const formPrefill = await dPage.evaluate(() => ({
      nameVal: document.querySelector('input[name="name"]')?.value ?? '',
      phoneVal: document.querySelector('input[name="phone"]')?.value ?? '',
      syncCheckbox: !!Array.from(document.querySelectorAll('label')).find((l) =>
        l.textContent?.includes('account profile')
      ),
    }));
    console.log('Checkout Add New Form Prefill:', JSON.stringify(formPrefill));
    assert(
      formPrefill.nameVal.length > 0 && formPrefill.phoneVal.length >= 10,
      `Recipient Name/Phone not prefilled on + Add New Address: ${JSON.stringify(formPrefill)}`
    );
    await desktopCtx.close();

    console.log('ALL PLAYWRIGHT VERIFICATIONS PASSED');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
