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
  const consoleErrors = [];

  try {
    const viewports = [
      { name: 'mobile-320', width: 320, height: 700, mobile: true },
      { name: 'mobile-360', width: 360, height: 800, mobile: true },
      { name: 'mobile-390', width: 390, height: 844, mobile: true },
      { name: 'mobile-430', width: 430, height: 932, mobile: true },
      { name: 'tablet-768', width: 768, height: 1024, mobile: false },
      { name: 'desktop-1024', width: 1024, height: 768, mobile: false },
      { name: 'desktop-1366', width: 1366, height: 768, mobile: false },
      { name: 'desktop-1440', width: 1440, height: 900, mobile: false },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => consoleErrors.push(`[${vp.name}] PageError: ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !msg.text().includes('401') && !msg.text().includes('422')) {
          consoleErrors.push(`[${vp.name}] ConsoleError: ${msg.text()}`);
        }
      });

      await page.goto(APP_URL, { waitUntil: 'networkidle' });
      await page.locator('#doctor-profile img').first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});

      const m = await page.evaluate((viewport) => {
        const vw = viewport.width;
        const vh = viewport.height;
        const bodyText = document.body.innerText;

        const hero = document.querySelector('.hero');
        const sectionHeadingCount = document.querySelectorAll('#collection .section-heading').length;
        const grid = document.querySelector('#collection .homepage-product-grid');
        const cards = Array.from(document.querySelectorAll('#collection .homepage-product-grid > .product-card'));
        const banner2 = document.querySelector('#promotions');
        const doctor = document.querySelector('#doctor-profile');
        const doctorImg = document.querySelector('#doctor-profile img');
        const doctorName = document.querySelector('.doctor-profile-name');
        const doctorQual = document.querySelector('.doctor-profile-qualifications');
        const botanicalsSection = document.querySelector('#potent-botanicals');
        const botCards = Array.from(document.querySelectorAll('#potent-botanicals .ingredient-card'));

        const heroRect = hero?.getBoundingClientRect();
        const card1Rect = cards[0]?.getBoundingClientRect();
        const card2Rect = cards[1]?.getBoundingClientRect();
        const botRects = botCards.map((c) => c.getBoundingClientRect());

        // Ordering check
        const docOrder = Array.from(
          document.querySelectorAll('main > section'),
        ).map((s) => s.id || s.className.split(' ')[0]);

        // Fonts check
        const brandFont = document.querySelector('.mb-brand-text')
          ? getComputedStyle(document.querySelector('.mb-brand-text')).fontFamily
          : '';
        const prodTitleFont = document.querySelector('.product-caption h3')
          ? getComputedStyle(document.querySelector('.product-caption h3')).fontFamily
          : '';
        const bodyFont = getComputedStyle(document.querySelector('.horizons-storefront')).fontFamily;
        const priceFont = document.querySelector('.product-selling-price')
          ? getComputedStyle(document.querySelector('.product-selling-price')).fontFamily
          : '';
        const docNameFont = doctorName ? getComputedStyle(doctorName).fontFamily : '';
        const docQualFont = doctorQual ? getComputedStyle(doctorQual).fontFamily : '';
        const botNameFont = document.querySelector('.ingredient-card h4')
          ? getComputedStyle(document.querySelector('.ingredient-card h4')).fontFamily
          : '';
        const botSciFont = document.querySelector('.ingredient-card small')
          ? getComputedStyle(document.querySelector('.ingredient-card small')).fontFamily
          : '';

        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          hasUnwantedText:
            /thoughtfully chosen\.\s*naturally yours/i.test(bodyText) ||
            /your everyday essentials\./i.test(bodyText),
          sectionHeadingCount,
          heroHeight: heroRect ? Math.round(heroRect.height) : 0,
          gapHeroToCard: heroRect && card1Rect ? Math.round(card1Rect.top - heroRect.bottom) : -1,
          card1Top: card1Rect ? Math.round(card1Rect.top) : -1,
          card1VisibleAboveFold: card1Rect ? card1Rect.top < vh : false,
          cardCount: cards.length,
          card1Right: card1Rect ? Math.round(card1Rect.right) : 0,
          card2Right: card2Rect ? Math.round(card2Rect.right) : 0,
          gridOverflowX: grid ? getComputedStyle(grid).overflowX : '',
          gridScrollbarWidth: grid ? getComputedStyle(grid).scrollbarWidth : '',
          docOrder,
          doctorPresent: Boolean(doctor),
          doctorImgLoaded: doctorImg ? doctorImg.complete && doctorImg.naturalWidth > 0 : false,
          doctorNameText: doctorName?.textContent?.trim() ?? '',
          doctorQualText: doctorQual?.textContent?.trim() ?? '',
          botCount: botCards.length,
          botNames: botCards.map((c) => c.querySelector('h4')?.textContent?.trim()),
          bot2x2Row1SameY:
            botRects.length >= 2 ? Math.abs(botRects[0].top - botRects[1].top) <= 4 : false,
          botRow2BelowRow1:
            botRects.length >= 3 ? botRects[2].top > botRects[0].bottom + 4 : false,
          botMobileStacked:
            botRects.length >= 2 ? botRects[1].top > botRects[0].bottom + 4 : false,
          brandFont,
          prodTitleFont,
          bodyFont,
          priceFont,
          docNameFont,
          docQualFont,
          botNameFont,
          botSciFont,
          vw,
          vh,
        };
      }, vp);

      console.log(`[${vp.name}]`, {
        heroHeight: m.heroHeight,
        gapHeroToCard: m.gapHeroToCard,
        card1Top: m.card1Top,
        cardCount: m.cardCount,
        overflow: m.overflow,
        docOrder: m.docOrder,
        botNames: m.botNames,
        doctorNameText: m.doctorNameText,
        doctorQualText: m.doctorQualText,
        doctorImgLoaded: m.doctorImgLoaded,
      });

      assert.strictEqual(m.overflow, false, `Page-level horizontal overflow at ${vp.name}`);
      assert.strictEqual(m.sectionHeadingCount, 0, `Removed section heading must not exist at ${vp.name}`);
      assert.strictEqual(m.hasUnwantedText, false, `Removed heading copy must not appear at ${vp.name}`);
      assert.strictEqual(m.doctorPresent, true, `Doctor profile missing at ${vp.name}`);
      assert.strictEqual(m.doctorImgLoaded, true, `Doctor image failed to load at ${vp.name}`);
      assert.strictEqual(m.doctorNameText, 'Dr. Amol Magadum', `Doctor name mismatch at ${vp.name}`);
      assert.strictEqual(m.doctorQualText, 'B.A.M.S., M.D. (Ayurveda)', `Doctor qualification mismatch at ${vp.name}`);

      // Verify exact sequence Banner 1 -> #collection -> #promotions -> #doctor-profile
      const idxColl = m.docOrder.indexOf('collection');
      const idxPromo = m.docOrder.indexOf('promotions');
      const idxDoc = m.docOrder.indexOf('doctor-profile');
      const idxBot = m.docOrder.indexOf('potent-botanicals');
      assert.ok(idxColl === 1, `Collection must be immediately after hero slider at ${vp.name}: ${m.docOrder}`);
      assert.ok(idxDoc === idxPromo + 1, `Doctor profile must appear immediately after Banner 2 at ${vp.name}: ${m.docOrder}`);
      assert.ok(idxBot > idxPromo, `Potent botanicals missing after Banner 2 at ${vp.name}`);

      // Typography verification
      assert.match(m.brandFont, /Times New Roman/i, `Brand text font mismatch: ${m.brandFont}`);
      assert.match(m.prodTitleFont, /Times New Roman/i, `Product title font mismatch: ${m.prodTitleFont}`);
      assert.match(m.docNameFont, /Times New Roman/i, `Doctor name font mismatch: ${m.docNameFont}`);
      assert.match(m.botNameFont, /Times New Roman/i, `Botanical name font mismatch: ${m.botNameFont}`);
      assert.match(m.bodyFont, /Poppins/i, `Body font mismatch: ${m.bodyFont}`);
      assert.match(m.priceFont, /Poppins/i, `Price font mismatch: ${m.priceFont}`);
      assert.match(m.docQualFont, /Poppins/i, `Doctor qualification font mismatch: ${m.docQualFont}`);
      assert.match(m.botSciFont, /Poppins/i, `Scientific botanical font mismatch: ${m.botSciFont}`);

      // Botanicals assertions
      assert.strictEqual(m.botCount, 4, `Expected 4 active botanical cards at ${vp.name}`);
      assert.deepStrictEqual(m.botNames, ['Bhringraj', 'Til Oil', 'Amla', 'Brahmi']);

      if (vp.mobile) {
        assert.ok(
          m.heroHeight >= 258 && m.heroHeight <= 322,
          `Mobile hero height ${m.heroHeight}px outside 260-320px at ${vp.name}`,
        );
        assert.ok(m.card1VisibleAboveFold, `Product card 1 must start above the fold at ${vp.name}`);
        assert.ok(m.gapHeroToCard <= 28, `Gap between hero and products too big (${m.gapHeroToCard}px) at ${vp.name}`);
        assert.strictEqual(m.gridOverflowX, 'auto', `Mobile homepage grid must be horizontal carousel at ${vp.name}`);
        assert.strictEqual(m.gridScrollbarWidth, 'none', `Mobile carousel must hide scrollbar at ${vp.name}`);
        if (m.cardCount >= 2) {
          assert.ok(m.card1Right <= vp.width, `Card 1 clips horizontally at ${vp.name}`);
          assert.ok(m.card2Right <= vp.width + 2, `2 complete cards must sit side by side cleanly at ${vp.name}`);
        }
        assert.strictEqual(m.botMobileStacked, true, `Mobile botanicals must stack 1 per row at ${vp.name}`);
      } else {
        assert.ok(m.heroHeight >= 700, `Desktop/tablet hero dimensions should remain tall (${m.heroHeight}px) at ${vp.name}`);
        assert.strictEqual(m.bot2x2Row1SameY, true, `Desktop botanicals must form 2x2 grid row 1 at ${vp.name}`);
        assert.strictEqual(m.botRow2BelowRow1, true, `Desktop botanicals row 2 must sit cleanly below row 1 at ${vp.name}`);
      }

      // Capture above-the-fold screenshot
      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-top.png`), fullPage: false });

      if (vp.name === 'mobile-390' || vp.name === 'desktop-1440') {
        await page.locator('#doctor-profile').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-doctor.png`), fullPage: false });

        await page.locator('#potent-botanicals').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-botanicals.png`), fullPage: false });
      }

      await ctx.close();
    }

    assert.strictEqual(consoleErrors.length, 0, `Unexpected errors: ${consoleErrors.join('\n')}`);
    console.log('✅ All viewport, typography, carousel, doctor profile & potent botanicals checks PASSED.');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
