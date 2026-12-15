import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.APP_URL || 'http://localhost:5173';
const OUT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/brand-cert-display';

fs.mkdirSync(OUT_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function run() {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
  });

  try {
    // 1. Desktop 1440x900 checks
    const dCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const dPage = await dCtx.newPage();

    await dPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('.home-certifications-section', { timeout: 10000 });

    const homeDesktop = await dPage.evaluate(() => {
      const brand = document.querySelector('.mb-brand-text')?.textContent?.trim();
      const loginBtnBg = getComputedStyle(document.querySelector('.mb-login-btn')).backgroundColor;
      const buyBtnBg = getComputedStyle(document.querySelector('#collection .card-btn-buy')).backgroundColor;
      const certSection = document.querySelector('.home-certifications-section');
      const certText = certSection?.textContent?.trim() ?? '';
      const footer = document.querySelector('.site-footer');
      const footerAttr = document.querySelector('.footer-shree-shailam');
      const footerLogo = footerAttr?.querySelector('img.footer-yoginee-logo');
      const footerSpan = footerAttr?.querySelector('span');
      const certBottom = certSection?.getBoundingClientRect().bottom ?? 0;
      const footerTop = footer?.getBoundingClientRect().top ?? 0;
      const logoRect = footerLogo?.getBoundingClientRect();
      const spanRect = footerSpan?.getBoundingClientRect();
      const attrBottom = footerAttr?.getBoundingClientRect().bottom ?? 0;
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;

      return {
        brand,
        loginBtnBg,
        buyBtnBg,
        certText,
        certAboveFooter: certBottom <= footerTop + 2,
        footerAttrText: footerAttr?.textContent?.trim(),
        footerLogoComplete: footerLogo?.complete && footerLogo?.naturalWidth > 0,
        footerLogoRect: logoRect,
        textBelowLogo: Boolean(logoRect && spanRect && spanRect.top >= logoRect.bottom - 1),
        beforeSiteFooter: attrBottom <= footerTop + 2,
        overflow,
      };
    });

    console.log('Desktop Home:', JSON.stringify(homeDesktop));
    assert(homeDesktop.overflow <= 1, `Desktop overflow: ${homeDesktop.overflow}`);
    assert(homeDesktop.brand === 'Yoginee Healthcare', `Expected Yoginee Healthcare, got ${homeDesktop.brand}`);
    assert(homeDesktop.certText.includes('PRODUCTS CERTIFICATIONS'), 'Missing PRODUCTS CERTIFICATIONS heading');
    assert(homeDesktop.certText.includes('Approved Drug List'), 'Missing Approved Drug List');
    assert(homeDesktop.certText.includes('AUS-1044 KA/FDA-AUS/APM-01-2025'), 'Missing issued number');
    assert(homeDesktop.certText.includes('Yoginee Bhringa Hair Oil'), 'Missing product name in certifications section');
    assert(homeDesktop.certAboveFooter, 'PRODUCTS CERTIFICATIONS is not immediately before footer');
    assert(
      homeDesktop.footerAttrText === 'A Haircare Product by Shree Shailam',
      `Unexpected footer attribution text: ${homeDesktop.footerAttrText}`
    );
    assert(homeDesktop.footerLogoComplete, 'Footer Yoginee logo image failed to load');
    assert(
      (homeDesktop.footerLogoRect?.height ?? 0) >= 48,
      `Expected bigger Yoginee logo (>=48px), got ${homeDesktop.footerLogoRect?.height}`
    );
    assert(homeDesktop.textBelowLogo, 'Attribution text should appear directly below the Yoginee logo');
    assert(homeDesktop.beforeSiteFooter, 'Yoginee attribution should appear right before site-footer');

    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop-1440-top.png') });
    await dPage.locator('.home-certifications-section').scrollIntoViewIfNeeded();
    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop-1440-footer-cert.png') });

    // PDP Check (Yoginee Bhringa Hair Oil)
    await dPage.goto(`${BASE_URL}/product/yoginee-bhringa-hair-oil-100ml`, { waitUntil: 'networkidle' });
    await dPage.waitForSelector('.pdp-cert-badge', { timeout: 10000 });

    const pdpDesktop = await dPage.evaluate(() => {
      const title = document.querySelector('.pdp-title')?.textContent?.trim();
      const certBadge = document.querySelector('.pdp-cert-badge');
      const buyNow = document.querySelector('.pdp-btn-buy')?.getBoundingClientRect();
      const addCart = document.querySelector('.pdp-btn-cart')?.getBoundingClientRect();
      const hasPdfViewer = Boolean(
        document.querySelector('iframe[src*=".pdf"], embed[src*=".pdf"], a[download]')
      );
      return {
        title,
        certText: certBadge?.textContent?.trim(),
        buyNowBottom: buyNow?.bottom ?? 9999,
        addCartBottom: addCart?.bottom ?? 9999,
        vh: window.innerHeight,
        hasPdfViewer,
      };
    });

    console.log('Desktop PDP:', JSON.stringify(pdpDesktop));
    assert(pdpDesktop.title?.includes('Yoginee Bhringa Hair Oil'), `Product title changed unexpectedly: ${pdpDesktop.title}`);
    assert(pdpDesktop.certText?.includes('Approved Drug List'), 'Missing Approved Drug List on PDP');
    assert(pdpDesktop.certText?.includes('AUS-1044 KA/FDA-AUS/APM-01-2025'), 'Missing issued number on PDP');
    assert(!pdpDesktop.hasPdfViewer, 'Found unwanted PDF viewer or download link on PDP');
    assert(
      pdpDesktop.buyNowBottom <= pdpDesktop.vh && pdpDesktop.addCartBottom <= pdpDesktop.vh,
      `Desktop PDP buttons pushed below fold: buyNowBottom=${pdpDesktop.buyNowBottom}, vh=${pdpDesktop.vh}`
    );

    await dPage.screenshot({ path: path.join(OUT_DIR, 'desktop-1440-pdp.png') });
    await dCtx.close();

    // 2. Mobile 320px and 390px checks
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    const mPage = await mCtx.newPage();

    for (const vp of [
      { width: 320, height: 640 },
      { width: 390, height: 844 },
    ]) {
      await mPage.setViewportSize(vp);
      await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
      await mPage.waitForSelector('.footer-shree-shailam img', { timeout: 10000 });

      const mMetrics = await mPage.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const brand = document.querySelector('.mb-brand-text')?.textContent?.trim();
        const buyBottom = document.querySelector('#collection .product-card .card-btn-buy')?.getBoundingClientRect().bottom ?? 9999;
        const cartBottom = document.querySelector('#collection .product-card .card-btn-cart')?.getBoundingClientRect().bottom ?? 9999;
        const logo = document.querySelector('.footer-yoginee-logo');
        return {
          overflow,
          brand,
          buyBottom,
          cartBottom,
          vh: window.innerHeight,
          logoWidth: logo?.getBoundingClientRect().width ?? 0,
        };
      });
      console.log(`Mobile ${vp.width}x${vp.height}:`, JSON.stringify(mMetrics));
      assert(mMetrics.overflow <= 1, `Mobile overflow on ${vp.width}: ${mMetrics.overflow}`);
      assert(mMetrics.brand === 'Yoginee Healthcare', `Mobile header brand wrong: ${mMetrics.brand}`);
      assert(mMetrics.buyBottom <= mMetrics.vh && mMetrics.cartBottom <= mMetrics.vh, `CTAs below fold on ${vp.width}x${vp.height}`);
    }

    await mPage.setViewportSize({ width: 390, height: 844 });
    await mPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-390-top.png') });
    await mPage.locator('.site-footer').scrollIntoViewIfNeeded();
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-390-footer-cert.png') });

    await mCtx.close();
    console.log('ALL BRAND & CERTIFICATE DISPLAY CHECKS PASSED');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
