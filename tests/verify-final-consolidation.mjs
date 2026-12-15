import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.APP_URL || 'http://localhost:5173';
const OUT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/final-consolidation';

fs.mkdirSync(OUT_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

const MOBILE_VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const DESKTOP_VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

async function collectHomeMetrics(page) {
  return page.evaluate(() => {
    const docEl = document.documentElement;
    const overflow = docEl.scrollWidth - docEl.clientWidth;
    const scrollHeight = docEl.scrollHeight;
    const bodyText = document.body.innerText;

    // Sequence of top-level blocks under <main> (Banner 1 sits inside .hero-frame)
    const mainChildren = Array.from(document.querySelectorAll('main > .hero-frame, main > section'));
    const sectionOrder = mainChildren.map((s) => s.id || s.className.split(' ')[0]);

    // 1. Product card image fit & ribbon check
    const prodImgBox = document.querySelector('#collection .product-image');
    const prodImg = prodImgBox?.querySelector('img');
    const prodBoxRect = prodImgBox?.getBoundingClientRect();
    const prodImgRect = prodImg?.getBoundingClientRect();

    const buyBtn = document.querySelector('#collection .card-btn-buy');
    const cartBtn = document.querySelector('#collection .card-btn-cart');
    const buyRect = buyBtn?.getBoundingClientRect();
    const cartRect = cartBtn?.getBoundingClientRect();

    // Banner 2 (#promotions) & Doctor (#doctor-profile)
    const promotionsSections = document.querySelectorAll('#promotions');
    const doctorSections = document.querySelectorAll('#doctor-profile');
    const promoImg = document.querySelector('#promotions img');
    const doctorCard = document.querySelector('#doctor-profile .doctor-card');
    const doctorImg = document.querySelector('#doctor-profile .doctor-portrait-frame img');
    const doctorName = document.querySelector('#doctor-profile .doctor-profile-name');
    const doctorQual = document.querySelector('#doctor-profile .doctor-profile-qualifications');
    const doctorSpec = document.querySelector('#doctor-profile .doctor-specialization-line');
    const doctorBio = document.querySelector('#doctor-profile .doctor-bio-text');

    const docImgRect = doctorImg?.getBoundingClientRect();
    const docNameRect = doctorName?.getBoundingClientRect();
    const docQualRect = doctorQual?.getBoundingClientRect();
    const docSpecRect = doctorSpec?.getBoundingClientRect();
    const docBioRect = doctorBio?.getBoundingClientRect();
    const doctorCardRect = doctorCard?.getBoundingClientRect();

    // 10 Botanical ingredients with equal heights and descriptions
    const botCards = Array.from(document.querySelectorAll('#potent-botanicals .ingredient-card'));
    const botDescs = botCards.map(
      (c) => c.querySelector('.ingredient-card-desc')?.textContent?.trim() || '',
    );
    const botRow1Heights = botCards
      .slice(0, 2)
      .map((c) => Math.round(c.getBoundingClientRect().height));
    const botDesktopRow1Heights = botCards
      .slice(0, 5)
      .map((c) => Math.round(c.getBoundingClientRect().height));
    const botRowTops = botCards.slice(0, 2).map((c) => Math.round(c.getBoundingClientRect().top));
    const botDesktopRowTops = botCards
      .slice(0, 5)
      .map((c) => Math.round(c.getBoundingClientRect().top));

    // Dosage & How to Use (Premium card + concise benefits)
    const dosageSection = document.querySelector('#dosage-how-to-use');
    const dosageHeading = dosageSection?.querySelector('.dosage-heading')?.textContent?.trim() || '';
    const dosagePoints = Array.from(
      dosageSection?.querySelectorAll('.dosage-point-item') ?? [],
    ).map((el) => el.textContent?.trim() || '');
    const dosageBenefits = Array.from(
      dosageSection?.querySelectorAll('.dosage-benefit-pill') ?? [],
    ).map((el) => el.textContent?.trim() || '');
    const navText = document.querySelector('.desktop-nav.mb-subnav')?.textContent || '';

    // Reviews
    const reviewsSection = document.querySelector('#reviews');
    const reviewsTrack = document.querySelector('#reviews .reviews-carousel-track');
    const dots = document.querySelectorAll('#reviews .reviews-dot');

    // Shri Shailam Attribution directly after reviews (and NOT in footer)
    const attrSections = document.querySelectorAll('.shri-shailam-attribution-section');
    const attrSection = attrSections[0];
    const attrLogo = attrSection?.querySelector('.shri-shailam-yoginee-logo');
    const attrSpan = attrSection?.querySelector('.shri-shailam-attribution-row span');
    const attrLogoRect = attrLogo?.getBoundingClientRect();
    const attrSpanRect = attrSpan?.getBoundingClientRect();
    const attrStyle = attrSection?.querySelector('.shri-shailam-attribution-row')
      ? getComputedStyle(attrSection.querySelector('.shri-shailam-attribution-row'))
      : null;
    const footerText = document.querySelector('footer.site-footer')?.textContent || '';

    // Contact icons & addresses
    const channelLinks = Array.from(document.querySelectorAll('#contact .contact-icon-btn')).map(
      (el) => ({
        label: el.getAttribute('aria-label') || el.textContent?.trim() || '',
        href: el.getAttribute('href') || '',
      }),
    );
    const addressCards = Array.from(
      document.querySelectorAll('#contact .contact-address-card'),
    ).map((c) => ({
      label: c.querySelector('.contact-address-head')?.textContent?.trim() || '',
      text: c.textContent?.trim() || '',
    }));

    return {
      overflow,
      scrollHeight,
      sectionOrder,
      hasMisspelledShree: /Shree\s*Shailam|Shreeshailam/i.test(bodyText),
      prodBoxSize: prodBoxRect
        ? { w: Math.round(prodBoxRect.width), h: Math.round(prodBoxRect.height) }
        : null,
      prodImgSize: prodImgRect
        ? { w: Math.round(prodImgRect.width), h: Math.round(prodImgRect.height) }
        : null,
      buyVisibleInFirstScreen: Boolean(buyRect && buyRect.bottom <= window.innerHeight + 6),
      cartVisibleInFirstScreen: Boolean(cartRect && cartRect.bottom <= window.innerHeight + 6),
      promotionsCount: promotionsSections.length,
      doctorCount: doctorSections.length,
      promoImgLoaded: Boolean(promoImg && promoImg.complete && promoImg.naturalWidth > 0),
      doctorHeight: doctorCardRect ? Math.round(doctorCardRect.height) : 0,
      doctorName: doctorName?.textContent?.trim() || '',
      doctorQual: doctorQual?.textContent?.trim() || '',
      doctorCenteredImgAboveText: Boolean(
        docImgRect &&
          docNameRect &&
          docQualRect &&
          docSpecRect &&
          docBioRect &&
          docImgRect.bottom <= docNameRect.top + 2 &&
          docNameRect.bottom <= docQualRect.top + 2 &&
          docQualRect.bottom <= docSpecRect.top + 2 &&
          docSpecRect.bottom <= docBioRect.top + 2 &&
          Math.abs(docImgRect.left + docImgRect.width / 2 - (docNameRect.left + docNameRect.width / 2)) <=
            8,
      ),
      doctorCenteredAlign: doctorCard ? getComputedStyle(doctorCard).textAlign : '',
      botCount: botCards.length,
      botAllHaveDesc: botDescs.every((d) => d.length >= 15),
      botMobileTwoCols:
        botRowTops.length === 2 ? Math.abs(botRowTops[0] - botRowTops[1]) <= 4 : false,
      botMobileEqualHeight:
        botRow1Heights.length === 2 ? Math.abs(botRow1Heights[0] - botRow1Heights[1]) <= 2 : false,
      botDesktopFiveCols:
        botDesktopRowTops.length === 5
          ? Math.max(...botDesktopRowTops) - Math.min(...botDesktopRowTops) <= 4
          : false,
      botDesktopEqualHeight:
        botDesktopRow1Heights.length === 5
          ? Math.max(...botDesktopRow1Heights) - Math.min(...botDesktopRow1Heights) <= 2
          : false,
      dosageHeading,
      dosagePoints,
      dosageBenefits,
      navHasRemovedItems: /philosophy|craftsmanship|origin|ownership|our story|authenticity/i.test(navText),
      bodyHasPhilosophyOrCraftsmanship: Boolean(
        document.querySelector('#philosophy, .principles, #brand-story'),
      ),
      reviewsPresent: Boolean(reviewsSection),
      reviewsCarouselOverflowX: reviewsTrack ? getComputedStyle(reviewsTrack).overflowX : '',
      hasReviewDots: dots.length > 0,
      attrCount: attrSections.length,
      attrText: attrSpan?.textContent?.trim() || '',
      attrLogoComplete: Boolean(attrLogo?.complete && attrLogo?.naturalWidth > 0),
      attrSideBySideLogoLeft: Boolean(
        attrLogoRect &&
          attrSpanRect &&
          attrLogoRect.right <= attrSpanRect.left + 4 &&
          Math.abs(
            attrLogoRect.top + attrLogoRect.height / 2 - (attrSpanRect.top + attrSpanRect.height / 2),
          ) <= 14,
      ),
      attrJustify: attrStyle?.justifyContent || '',
      footerHasAttrDuplicate: /Haircare Product/i.test(footerText),
      channelLinks,
      addressCards,
    };
  });
}

async function run() {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
  });

  try {
    // 1. Mobile checks
    for (const vp of MOBILE_VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.waitForSelector('#collection .product-card', { timeout: 10000 });
      await page.waitForSelector('#potent-botanicals .ingredient-card', { timeout: 10000 });
      await page.waitForSelector('#promotions img', { timeout: 10000 });

      const m = await collectHomeMetrics(page);
      console.log(`Mobile ${vp.width}x${vp.height}:`, JSON.stringify({
        overflow: m.overflow,
        sectionOrder: m.sectionOrder,
        buyVisible: m.buyVisibleInFirstScreen,
        cartVisible: m.cartVisibleInFirstScreen,
        doctorHeight: m.doctorHeight,
        doctorCentered: m.doctorCenteredImgAboveText,
        botCount: m.botCount,
        botMobileTwoCols: m.botMobileTwoCols,
        botMobileEqualHeight: m.botMobileEqualHeight,
        attrSideBySideLogoLeft: m.attrSideBySideLogoLeft,
      }));

      assert(m.overflow <= 1, `Mobile ${vp.width} overflow: ${m.overflow}`);
      assert(!m.hasMisspelledShree, `Misspelled Shree Shailam found on mobile ${vp.width}`);
      if (vp.width >= 360) {
        assert(m.buyVisibleInFirstScreen, `Buy Now hidden below fold on ${vp.width}`);
        assert(m.cartVisibleInFirstScreen, `Add to Cart hidden below fold on ${vp.width}`);
      }

      // Verify exact homepage section order:
      // Banner 1 -> #collection -> #doctor-profile -> #promotions (Banner 2) -> #potent-botanicals -> Certifications -> Dosage -> Reviews -> Shri Shailam -> Contact
      const idxHero = m.sectionOrder.indexOf('hero-frame');
      const idxColl = m.sectionOrder.indexOf('collection');
      const idxDoc = m.sectionOrder.indexOf('doctor-profile');
      const idxPromo = m.sectionOrder.indexOf('promotions');
      const idxBot = m.sectionOrder.indexOf('potent-botanicals');
      const idxDosage = m.sectionOrder.indexOf('dosage-how-to-use');
      const idxReviews = m.sectionOrder.indexOf('reviews');
      const idxAttr = m.sectionOrder.indexOf('shri-shailam-attribution-section');
      const idxContact = m.sectionOrder.indexOf('contact');

      assert(idxHero === 0, `Banner 1 not first: ${m.sectionOrder}`);
      assert(idxColl === 1, `Collection must follow Hero: ${m.sectionOrder}`);
      assert(
        idxDoc === idxColl + 1 && idxPromo === idxDoc + 1 && idxBot === idxPromo + 1,
        `Doctor -> Banner 2 -> Botanicals order invalid: ${m.sectionOrder}`,
      );
      assert(idxDosage > idxBot && idxReviews === idxDosage + 1, `Dosage must immediately precede Reviews: ${m.sectionOrder}`);
      assert(idxAttr === idxReviews + 1 && idxContact === idxAttr + 1, `Shri Shailam must be directly after Reviews: ${m.sectionOrder}`);
      assert(!m.bodyHasPhilosophyOrCraftsmanship, 'Philosophy/Principles/BrandStory section still present on homepage');
      assert(m.dosageBenefits.length >= 4, `Expected concise packaging benefits inside Dosage card, got ${m.dosageBenefits.length}`);

      assert(m.promotionsCount === 1 && m.promoImgLoaded, 'Banner 2 missing or image failed');
      assert(m.doctorCount === 1, 'Doctor profile missing or duplicated');
      assert(
        m.doctorCenteredImgAboveText && m.doctorCenteredAlign === 'center',
        `Doctor layout not centered with image above text on ${vp.width}`,
      );
      assert(
        m.doctorHeight > 120 && m.doctorHeight <= vp.height * 0.56,
        `Doctor height ${m.doctorHeight} too tall for compact mobile ${vp.height}`,
      );
      assert(
        m.doctorQual.length > 0,
        `Doctor qualifications missing: ${m.doctorQual}`,
      );

      assert(m.botCount === 10 && m.botAllHaveDesc, 'Ingredients missing descriptions or count !== 10');
      assert(m.botMobileTwoCols && m.botMobileEqualHeight, 'Mobile botanicals not equal-height 2-col');

      assert(m.attrCount === 1 && !m.footerHasAttrDuplicate, 'Shri Shailam attribution duplicated or in wrong spot');
      assert(m.attrText === 'A Haircare Product by Shri Shailam', `Attribution text mismatch: ${m.attrText}`);
      assert(m.attrLogoComplete && m.attrSideBySideLogoLeft, 'Attribution logo missing or not left-aligned in row');

      if (vp.width === 390) {
        await page.screenshot({ path: path.join(OUT_DIR, 'mobile-390-home-top.png') });
        await page.locator('#doctor-profile').scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT_DIR, 'mobile-390-doctor-banner2.png') });
        await page.locator('#dosage-how-to-use').scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT_DIR, 'mobile-390-dosage-reviews-attr.png') });
        await page.locator('.shri-shailam-attribution-section').scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT_DIR, 'mobile-390-reviews-shri-shailam.png') });
      }
      await ctx.close();
    }

    // 2. Desktop checks + Verify Admin YouTube icon toggle end-to-end (then restore clean state)
    for (const vp of DESKTOP_VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.waitForSelector('#collection .product-card', { timeout: 10000 });
      await page.waitForSelector('#promotions img', { timeout: 10000 });

      const m = await collectHomeMetrics(page);
      console.log(`Desktop ${vp.width}x${vp.height}:`, JSON.stringify({
        overflow: m.overflow,
        sectionOrder: m.sectionOrder,
        botCount: m.botCount,
        botDesktopFiveCols: m.botDesktopFiveCols,
        botDesktopEqualHeight: m.botDesktopEqualHeight,
        doctorCentered: m.doctorCenteredImgAboveText,
        channels: m.channelLinks.map((c) => c.label),
      }));

      assert(m.overflow <= 1, `Desktop ${vp.width} overflow: ${m.overflow}`);
      assert(!m.hasMisspelledShree, `Misspelled Shree Shailam on desktop ${vp.width}`);
      assert(!m.navHasRemovedItems, 'Desktop nav bar still contains Philosophy/Craftsmanship/Story/Authenticity');
      assert(!m.bodyHasPhilosophyOrCraftsmanship, 'Philosophy/Principles/BrandStory section still present on desktop');
      assert(m.botCount === 10 && m.botAllHaveDesc, 'Desktop botanicals count/desc invalid');
      assert(m.botDesktopFiveCols && m.botDesktopEqualHeight, 'Desktop botanicals not 5-col equal height');
      assert(m.doctorCenteredImgAboveText, 'Desktop Doctor image not centered above text');
      assert(
        m.dosageHeading === 'DOSAGE & HOW TO USE' &&
          m.dosagePoints.length === 3 &&
          m.dosageBenefits.length >= 4,
        'Dosage + Benefits premium card incomplete',
      );
      assert(m.attrText === 'A Haircare Product by Shri Shailam', `Desktop attribution mismatch: ${m.attrText}`);
      assert(
        m.channelLinks.some((c) => /instagram/i.test(c.label)) &&
          m.channelLinks.some((c) => c.href.includes('yogineehealthcare@gmail.com')),
        'Instagram or Email icon missing',
      );
      assert(m.addressCards.length === 2, 'Expected Office & Pharmacy address cards');

      if (vp.width === 1440) {
        await page.screenshot({ path: path.join(OUT_DIR, 'desktop-1440-home-full.png'), fullPage: true });
      }
      await ctx.close();
    }

    // 3. Verify Contact Icons include YouTube + Instagram + Email cleanly when configured in Admin settings
    const ytCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ytPage = await ytCtx.newPage();
    await ytPage.route('**/api/v1/settings/public', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      if (json?.data?.cmsConfig?.contactChannels) {
        json.data.cmsConfig.contactChannels.youtube = {
          url: 'https://www.youtube.com',
          enabled: true,
          sortOrder: 1,
        };
      }
      await route.fulfill({ response, json });
    });
    await ytPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await ytPage.waitForSelector('#contact .contact-icon-btn', { timeout: 8000 });
    const enabledIcons = await ytPage.evaluate(() =>
      Array.from(document.querySelectorAll('#contact .contact-icon-btn')).map((el) => ({
        label: el.getAttribute('aria-label'),
        href: el.getAttribute('href'),
      })),
    );
    console.log('Contact icons when YouTube configured:', JSON.stringify(enabledIcons));
    assert(
      enabledIcons.some((c) => c.label === 'YouTube' && c.href === 'https://www.youtube.com') &&
        enabledIcons.some((c) => c.label === 'Instagram') &&
        enabledIcons.some((c) => c.label === 'Email' && c.href?.startsWith('mailto:')),
      `Expected YouTube + Instagram + Email, got ${JSON.stringify(enabledIcons)}`,
    );
    await ytCtx.close();

    // 4. Verify storefront displays NO empty size/Standard Pack when variant name is null, while sized works
    const varCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const varPage = await varCtx.newPage();

    // 4a. Product WITH variant size ("200 ml") keeps variant label & Pack Size selector pills
    await varPage.route('**/api/v1/products**', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      const sizedVariants = [
        {
          id: '901',
          name: '200 ml',
          sku: 'YH-SIZED-200',
          mrpPaise: 45000,
          pricePaise: 39900,
          stock: 25,
          isDefault: true,
        },
      ];
      if (Array.isArray(json?.data)) {
        json.data = json.data.map((p) => ({ ...p, variants: sizedVariants }));
      } else if (json?.data) {
        json.data = { ...json.data, variants: sizedVariants };
      }
      await route.fulfill({ response, json });
    });

    await varPage.goto(`${BASE_URL}/product/yoginee-bhringa-hair-oil-100ml`, {
      waitUntil: 'networkidle',
    });
    await varPage.waitForSelector('.pdp-variant-subtitle', { timeout: 10000 });
    const sizedPdp = await varPage.evaluate(() => ({
      subtitle: document.querySelector('.pdp-variant-subtitle')?.textContent?.trim() || '',
      hasOptionRow: Boolean(document.querySelector('.pdp-option-row')),
      pillTexts: Array.from(document.querySelectorAll('.pdp-variant-pills button span')).map((s) =>
        s.textContent?.trim(),
      ),
    }));
    console.log('Sized product PDP:', JSON.stringify(sizedPdp));
    assert(
      sizedPdp.hasOptionRow &&
        sizedPdp.subtitle.includes('200 ml') &&
        sizedPdp.pillTexts.some((t) => t?.includes('200 ml')),
      `Sized PDP missing variant pills: ${JSON.stringify(sizedPdp)}`,
    );

    // 4b. Product with NULL variant name omits size labels everywhere and still adds to live cart
    await varPage.unroute('**/api/v1/products**');
    await varPage.route('**/api/v1/products**', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      const nullVariant = (v, idx) => (idx === 0 ? { ...v, name: null } : v);
      if (Array.isArray(json?.data)) {
        json.data = json.data.map((p) => ({
          ...p,
          variants: (p.variants || []).slice(0, 1).map(nullVariant),
        }));
      } else if (json?.data) {
        json.data = {
          ...json.data,
          variants: (json.data.variants || []).slice(0, 1).map(nullVariant),
        };
      }
      await route.fulfill({ response, json });
    });

    await varPage.goto(BASE_URL, { waitUntil: 'networkidle' });
    await varPage.waitForSelector('#collection .product-card', { timeout: 10000 });
    const unsizedCard = await varPage.evaluate(() => ({
      hasVariantText: Boolean(document.querySelector('#collection .product-variant-text')),
      hasStandardFallback: /Standard\s*Pack|Default\s*Variant/i.test(
        document.querySelector('#collection .product-card')?.textContent || '',
      ),
    }));
    console.log('Unsized product card:', JSON.stringify(unsizedCard));
    assert(
      !unsizedCard.hasVariantText && !unsizedCard.hasStandardFallback,
      `Unsized card showed blank or fallback size label: ${JSON.stringify(unsizedCard)}`,
    );

    await varPage.locator('#collection .product-card a').first().click();
    await varPage.waitForSelector('.pdp-variant-subtitle', { timeout: 10000 });
    const unsizedPdp = await varPage.evaluate(() => {
      const subtitle = document.querySelector('.pdp-variant-subtitle')?.textContent?.trim() || '';
      return {
        subtitle,
        hasOptionRow: Boolean(document.querySelector('.pdp-option-row')),
        hasStandardFallback: /Standard\s*Pack|Default\s*Variant/i.test(document.body.innerText),
        hasBuyAndCart:
          Boolean(document.querySelector('.pdp-btn-buy')) &&
          Boolean(document.querySelector('.pdp-btn-cart')),
      };
    });
    console.log('Unsized product PDP:', JSON.stringify(unsizedPdp));
    assert(
      !unsizedPdp.hasOptionRow &&
        !unsizedPdp.hasStandardFallback &&
        !unsizedPdp.subtitle.startsWith('·') &&
        unsizedPdp.subtitle.includes('SKU') &&
        unsizedPdp.hasBuyAndCart,
      `Unsized PDP display error: ${JSON.stringify(unsizedPdp)}`,
    );

    // Add unsized variant to cart & verify bag renders without Standard pack text
    await varPage.click('.pdp-btn-cart');
    await varPage.waitForTimeout(600);
    await varPage.goto(`${BASE_URL}/cart`, { waitUntil: 'networkidle' });
    await varPage.waitForSelector('.cart-line', { timeout: 10000 });
    const unsizedCartText = await varPage.locator('.cart-line').first().textContent();
    assert(
      unsizedCartText && !/Standard\s*pack|Default\s*Variant/i.test(unsizedCartText),
      `Cart showed fallback variant text: ${unsizedCartText}`,
    );
    await varCtx.close();

    console.log('ALL FINAL HOME ORDER & CONTENT REFINEMENT CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
