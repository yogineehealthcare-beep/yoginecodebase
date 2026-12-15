import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/mobile-conversion';

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const consoleErrors = [];

  try {
    // 1. Mobile above-the-fold Banner 1 + immediate products across 320, 360, 390, 430 + tablet/desktop
    const viewports = [
      { name: 'mobile-320', width: 320, height: 700, mobile: true },
      { name: 'mobile-360', width: 360, height: 800, mobile: true },
      { name: 'mobile-390', width: 390, height: 844, mobile: true },
      { name: 'mobile-430', width: 430, height: 932, mobile: true },
      { name: 'tablet-768', width: 768, height: 1024, mobile: false },
      { name: 'desktop-1024', width: 1024, height: 768, mobile: false },
      { name: 'desktop-1440', width: 1440, height: 900, mobile: false },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => consoleErrors.push(`[${vp.name}] ${e.message}`));

      await page.goto(APP_URL, { waitUntil: 'networkidle' });

      const metrics = await page.evaluate((vh) => {
        const hero = document.querySelector('.hero');
        const heading = document.querySelector('#collection .section-heading h2');
        const card = document.querySelector('#collection .product-card');
        const cardImg = card?.querySelector('.product-image');
        const mrp = card?.querySelector('.product-mrp-price');
        const selling = card?.querySelector('.product-selling-price');
        const disc = card?.querySelector('.product-discount-badge');
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          heroH: hero ? Math.round(hero.getBoundingClientRect().height) : 0,
          headingTop: heading ? Math.round(heading.getBoundingClientRect().top) : -1,
          cardTop: card ? Math.round(card.getBoundingClientRect().top) : -1,
          cardImgTop: cardImg ? Math.round(cardImg.getBoundingClientRect().top) : -1,
          visibleHeading: heading ? heading.getBoundingClientRect().top < vh : false,
          visibleCard: cardImg ? cardImg.getBoundingClientRect().top < vh : false,
          sellingText: selling?.textContent?.trim() ?? null,
          mrpText: mrp?.textContent?.trim() ?? null,
          mrpDecoration: mrp ? getComputedStyle(mrp).textDecorationLine : null,
          discText: disc?.textContent?.trim() ?? null,
        };
      }, vp.height);

      console.log(`[${vp.name}]`, metrics);
      assert.strictEqual(metrics.overflow, false, `Horizontal overflow at ${vp.name}`);
      assert.ok(metrics.sellingText, `Selling price missing at ${vp.name}`);
      assert.ok(metrics.mrpText, `Original MRP missing at ${vp.name}`);
      assert.ok(metrics.mrpDecoration?.includes('line-through'), `MRP strikethrough missing at ${vp.name}`);
      assert.ok(metrics.discText?.includes('% OFF'), `Discount badge missing at ${vp.name}`);

      if (vp.mobile) {
        assert.ok(metrics.heroH >= 300 && metrics.heroH <= 380, `Hero height out of 300-380px range at ${vp.name}: ${metrics.heroH}`);
        assert.ok(metrics.visibleHeading, `Product heading below fold at ${vp.name}`);
        assert.ok(metrics.visibleCard, `Product card image not visible above fold at ${vp.name}`);
      }

      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-home.png`), fullPage: false });

      // On 390x844 also capture Banner 1 slides 2 and 3 to verify mobile framing
      if (vp.name === 'mobile-390') {
        const nextBtn = page.locator('button[aria-label="Next hero slide"]');
        if (await nextBtn.count()) {
          await nextBtn.click();
          await page.waitForTimeout(450);
          await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-390-slide2.png'), fullPage: false });
          await nextBtn.click();
          await page.waitForTimeout(450);
          await page.screenshot({ path: path.join(SHOT_DIR, 'mobile-390-slide3.png'), fullPage: false });
        }
      }

      await ctx.close();
    }

    // 2. Verify exact 499 -> 349 (30% OFF) calculation & Certificates placement + modal click-to-view
    const verifyCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const verifyPage = await verifyCtx.newPage();

    await verifyPage.route('**/api/v1/products**', async (route) => {
      const resp = await route.fetch();
      const json = await resp.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        json.data[0].mrpPaise = 49900;
        json.data[0].pricePaise = 34900;
        if (Array.isArray(json.data[0].variants) && json.data[0].variants.length > 0) {
          json.data[0].variants[0].mrpPaise = 49900;
          json.data[0].variants[0].pricePaise = 34900;
        }
      }
      await route.fulfill({ response: resp, json });
    });

    await verifyPage.route('**/api/v1/certificates', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id: 'cert-101',
              title: 'AYUSH GMP Manufacturing Accreditation',
              issuingOrganization: 'Department of AYUSH',
              issuedDate: 'March 2025',
              description: 'Authentic herbal formulation certification.',
              imageUrl: '/assets/logo.png',
              pdfUrl: null,
              sortOrder: 1,
              isPublished: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        }),
      });
    });

    await verifyPage.goto(APP_URL, { waitUntil: 'networkidle' });
    const checkOrderAndPrices = await verifyPage.evaluate(() => {
      const card = document.querySelector('#collection .product-card');
      const selling = card?.querySelector('.product-selling-price')?.textContent?.trim();
      const mrp = card?.querySelector('.product-mrp-price')?.textContent?.trim();
      const disc = card?.querySelector('.product-discount-badge')?.textContent?.trim();

      const mainChildren = Array.from(document.querySelectorAll('main > section'));
      const sequence = mainChildren.map((el) => el.id || el.className.split(' ')[0]);
      return { selling, mrp, disc, sequence };
    });

    console.log('[Pricing + Order]', checkOrderAndPrices);
    assert.strictEqual(checkOrderAndPrices.selling, '₹349');
    assert.strictEqual(checkOrderAndPrices.mrp, '₹499');
    assert.strictEqual(checkOrderAndPrices.disc, '30% OFF');

    const banner2Idx = checkOrderAndPrices.sequence.indexOf('promotions');
    const certIdx = checkOrderAndPrices.sequence.indexOf('certificates');
    const brandIdx = checkOrderAndPrices.sequence.indexOf('brand-story');
    const reviewIdx = checkOrderAndPrices.sequence.indexOf('reviews');
    const contactIdx = checkOrderAndPrices.sequence.indexOf('contact');
    assert.ok(banner2Idx > 0 && certIdx === banner2Idx + 1, `Expected #certificates right after #promotions: ${checkOrderAndPrices.sequence.join(' -> ')}`);
    assert.ok(certIdx < brandIdx && brandIdx < reviewIdx && reviewIdx < contactIdx, `Unexpected section sequence: ${checkOrderAndPrices.sequence.join(' -> ')}`);

    // Screenshot Certificates section + open modal
    const certSection = verifyPage.locator('#certificates');
    await certSection.scrollIntoViewIfNeeded();
    await verifyPage.waitForTimeout(250);
    await verifyPage.screenshot({ path: path.join(SHOT_DIR, 'mobile-390-certificates.png'), fullPage: false });

    await verifyPage.click('.certificate-action-btn');
    await verifyPage.waitForSelector('#cert-modal-title', { timeout: 3000 });
    await verifyPage.screenshot({ path: path.join(SHOT_DIR, 'mobile-390-certificate-modal.png'), fullPage: false });
    await verifyCtx.close();

    assert.strictEqual(consoleErrors.length, 0, `Errors: ${consoleErrors.join('; ')}`);
    console.log('\n✓ MOBILE CONVERSION, PRICING, HOMEPAGE ORDER & CERTIFICATES VERIFICATION PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
