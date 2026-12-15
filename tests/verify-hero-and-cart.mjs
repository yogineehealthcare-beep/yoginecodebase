import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SCREENSHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/hero-restored';

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function run() {
  console.log('--- 1. Verifying Full-Screen Hostinger Horizons Hero Across All Required Viewports ---');
  const browser = await chromium.launch({ channel: 'msedge', headless: true });

  const viewports = [
    { name: '1440x900', width: 1440, height: 900, mobile: false },
    { name: '1024x768', width: 1024, height: 768, mobile: false },
    { name: '768x1024', width: 768, height: 1024, mobile: false },
    { name: '430x932', width: 430, height: 932, mobile: true },
    { name: '390x844', width: 390, height: 844, mobile: true },
    { name: '360x800', width: 360, height: 800, mobile: true },
    { name: '320x700', width: 320, height: 700, mobile: true },
  ];

  const consoleErrors = [];

  try {
    for (const vp of viewports) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      page.on('pageerror', (e) => consoleErrors.push(`[${vp.name}] PageError: ${e.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !msg.text().includes('422') && !msg.text().includes('401')) {
          consoleErrors.push(`[${vp.name}] ConsoleError: ${msg.text()}`);
        }
      });

      await page.goto(APP_URL, { waitUntil: 'networkidle' });

      const heroCheck = await page.evaluate(() => {
        const hero = document.querySelector('.hero');
        const link = document.querySelector('.hero-slide.is-active .hero-media-link');
        const img = document.querySelector('.hero-slide.is-active img, .hero > img');
        const overlaidTextCount = document.querySelectorAll('.hero-copy, .hero-shade, .hero-scroll, .hero-index, .hero .vertical-label').length;
        if (!hero || !link || !img) {
          return { missing: true };
        }
        const hr = hero.getBoundingClientRect();
        const lr = link.getBoundingClientRect();
        const ir = img.getBoundingClientRect();
        const imgStyle = getComputedStyle(img);

        return {
          missing: false,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          heroWidth: Math.round(hr.width),
          heroHeight: Math.round(hr.height),
          linkWidth: Math.round(lr.width),
          linkHeight: Math.round(lr.height),
          imgWidth: Math.round(ir.width),
          imgHeight: Math.round(ir.height),
          overlaidTextCount,
          href: link.getAttribute('href'),
          objectFit: imgStyle.objectFit,
          imgPosition: imgStyle.position,
        };
      });

      console.log(`  [${vp.name}]`, heroCheck);
      assert.strictEqual(heroCheck.missing, false, `Hero elements missing at ${vp.name}`);
      assert.strictEqual(heroCheck.overflow, false, `Horizontal overflow at ${vp.name}`);
      assert.strictEqual(heroCheck.overlaidTextCount, 0, `Banner 1 must have zero overlaid text elements at ${vp.name}`);
      assert.ok(Boolean(heroCheck.href), `Whole Banner 1 image must wrap in clickable link at ${vp.name}`);
      assert.ok(
        Math.abs(heroCheck.imgWidth - heroCheck.heroWidth) <= 2,
        `Hero image width (${heroCheck.imgWidth}) must cover full hero width (${heroCheck.heroWidth}) at ${vp.name}`,
      );
      assert.ok(
        Math.abs(heroCheck.imgHeight - heroCheck.heroHeight) <= 2,
        `Hero image height (${heroCheck.imgHeight}) must cover full hero height (${heroCheck.heroHeight}) at ${vp.name}`,
      );
      assert.ok(
        Math.abs(heroCheck.linkWidth - heroCheck.heroWidth) <= 2 &&
          Math.abs(heroCheck.linkHeight - heroCheck.heroHeight) <= 2,
        `Clickable link must span full Banner 1 area at ${vp.name}`,
      );
      assert.strictEqual(heroCheck.objectFit, 'cover', `Hero image object-fit must be cover at ${vp.name}`);

      if (vp.mobile) {
        assert.ok(
          heroCheck.heroHeight >= 300 && heroCheck.heroHeight <= 380,
          `Mobile Banner 1 height must be 300-380px (got ${heroCheck.heroHeight}px) at ${vp.name}`,
        );
        const collectionVisible = await page.evaluate((vh) => {
          const heading = document.querySelector('#collection .section-heading h2');
          if (!heading) return { visible: false, top: -1 };
          const r = heading.getBoundingClientRect();
          return { visible: r.top < vh, top: Math.round(r.top) };
        }, vp.height);
        assert.ok(
          collectionVisible.visible,
          `Product heading must appear inside initial mobile viewport (top=${collectionVisible.top}, vh=${vp.height}) at ${vp.name}`,
        );
      } else {
        assert.ok(
          heroCheck.heroHeight >= vp.height - 2,
          `Desktop/tablet hero should remain full viewport (got ${heroCheck.heroHeight} vs ${vp.height}) at ${vp.name}`,
        );
      }

      // Capture above-the-fold hero screenshot
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `hero-${vp.name}.png`),
        fullPage: false,
      });

      await context.close();
    }

    console.log('\n--- 2. Testing Mixed-Media Carousel Lifecycle (Image duration vs Real Video ended event) ---');
    const carouselCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const carouselPage = await carouselCtx.newPage();

    // Generate a real 4.2-second WebM video buffer in Chromium via MediaRecorder
    await carouselPage.goto(APP_URL, { waitUntil: 'domcontentloaded' });
    const webmBytes = await carouselPage.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext('2d');
      let frame = 0;
      const interval = setInterval(() => {
        ctx.fillStyle = frame % 2 === 0 ? '#242321' : '#35312c';
        ctx.fillRect(0, 0, 160, 90);
        frame++;
      }, 100);
      const stream = canvas.captureStream(10);
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const done = new Promise((resolve) => {
        rec.onstop = resolve;
      });
      rec.start();
      await new Promise((r) => setTimeout(r, 4200));
      rec.stop();
      clearInterval(interval);
      await done;
      const blob = new Blob(chunks, { type: 'video/webm' });
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    const videoBuffer = Buffer.from(webmBytes);

    await carouselPage.route('**/test-hero-video.webm', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'video/webm',
          'Content-Length': String(videoBuffer.length),
          'Accept-Ranges': 'bytes',
        },
        body: videoBuffer,
      });
    });

    await carouselPage.route('**/api/v1/banners?placement=banner_1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id: 'm1',
              placement: 'banner_1',
              mediaType: 'image',
              title: "Rooted in nature.\nMade for *you.*",
              subheading: 'THE ART OF EVERYDAY AYURVEDA',
              subtitle: "Nature's wisdom. Your ritual.",
              description: 'Discover thoughtful Ayurvedic care for your hair.',
              desktopImage: '/assets/banners/horizons-hero.png',
              mobileImage: '/assets/banners/horizons-hero.png',
              focalPoint: 'center center',
              indexCaption: 'SLIDE ONE',
              buttonText: 'Discover the collection',
              buttonLink: '/shop',
              sortOrder: 1,
              durationSeconds: 2,
              isActive: true,
            },
            {
              id: 'm2',
              placement: 'banner_1',
              mediaType: 'video',
              title: "Pure Botanicals.\nCold Infused.",
              subheading: 'AUTHENTIC AYURVEDA',
              subtitle: 'Shri Shailam Pharmacy',
              description: 'Traditional decoction in motion.',
              desktopImage: '/assets/banners/horizons-hero.png',
              mobileImage: '/assets/banners/horizons-hero.png',
              videoUrl: '/test-hero-video.webm',
              posterImage: '/assets/banners/horizons-hero.png',
              focalPoint: 'center center',
              indexCaption: 'VIDEO FEATURE',
              buttonText: 'Shop 100 ml',
              buttonLink: '/shop',
              sortOrder: 2,
              durationSeconds: 2,
              isActive: true,
            },
            {
              id: 'm3',
              placement: 'banner_1',
              mediaType: 'image',
              title: "Small Batch.\nPure Relief.",
              subheading: 'DIRECT SCALP CARE',
              subtitle: 'Nippani Heritage',
              description: 'Zero mineral oils or artificial fragrance.',
              desktopImage: '/assets/banners/hero-bhringa-desktop.webp',
              mobileImage: '/assets/banners/hero-bhringa-mobile.webp',
              focalPoint: '65% center',
              indexCaption: 'SLIDE THREE',
              buttonText: 'View Oil',
              buttonLink: '/shop',
              sortOrder: 3,
              durationSeconds: 3,
              isActive: true,
            },
          ],
        }),
      });
    });

    await carouselPage.goto(APP_URL, { waitUntil: 'domcontentloaded' });
    await carouselPage.waitForSelector('.hero-controls-bar .slider-dot', { timeout: 10000 });
    const getActiveSlideLabel = () =>
      carouselPage.evaluate(() => {
        const dots = Array.from(document.querySelectorAll('.hero-controls-bar .slider-dot'));
        const idx = dots.findIndex((d) => d.classList.contains('active'));
        const label = document.querySelector('.hero-slide.is-active .hero-media-link')?.getAttribute('aria-label') || '';
        return { idx, label };
      });
    let slideInfo = await getActiveSlideLabel();
    assert.strictEqual(slideInfo.idx, 0, `Expected slide 1 active, got idx=${slideInfo.idx}`);

    // Wait 2.3s -> image durationSeconds=2 must auto-advance to Slide 2 (VIDEO FEATURE)
    await carouselPage.waitForTimeout(2300);
    slideInfo = await getActiveSlideLabel();
    assert.strictEqual(slideInfo.idx, 1, `Expected auto-advance to slide 2 video, got idx=${slideInfo.idx}`);

    // Verify video does NOT have loop attribute and is actively playing
    const videoState = await carouselPage.evaluate(() => {
      const v = document.querySelector('.hero-slide.is-active video');
      return v ? { hasLoop: v.hasAttribute('loop'), muted: v.muted, paused: v.paused } : null;
    });
    assert.strictEqual(videoState?.hasLoop, false, 'Hero video slide must NOT have loop attribute');
    assert.strictEqual(videoState?.muted, true, 'Hero video slide must be muted');

    // Wait 2.4s (longer than durationSeconds=2) -> real 4.2s video must STILL be active!
    await carouselPage.waitForTimeout(2400);
    slideInfo = await getActiveSlideLabel();
    assert.strictEqual(
      slideInfo.idx,
      1,
      `Video slide must NOT advance on an arbitrary 2s timer before real playback completes! Got idx=${slideInfo.idx}`,
    );

    // Wait up to 4s for the real 4.2s WebM video to finish playing naturally (`ended` event) -> Slide 3
    await carouselPage.waitForFunction(
      () => {
        const dots = Array.from(document.querySelectorAll('.hero-controls-bar .slider-dot'));
        return dots.findIndex((d) => d.classList.contains('active')) === 2;
      },
      { timeout: 5000 },
    );

    // Verify manual Next arrow wraps back to Slide 1
    await carouselPage.click('button[aria-label="Next hero slide"]');
    await carouselPage.waitForTimeout(300);
    slideInfo = await getActiveSlideLabel();
    assert.strictEqual(slideInfo.idx, 0, `Expected manual wrap back to slide 1, got idx=${slideInfo.idx}`);
    console.log('  ✓ Real mixed-media carousel lifecycle passed (2s image -> 4.2s real video waits for ended -> slide 3 -> manual wrap).');
    await carouselCtx.close();

    console.log('\n--- 3. Testing Optimistic Cart Updates, Deduplication, Stock Rollback & Persistence ---');
    const cartCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const cartPage = await cartCtx.newPage();

    // Find genuine product slug
    await cartPage.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    const firstProductHref = await cartPage.locator('a.product-image').first().getAttribute('href');
    assert.ok(firstProductHref, 'Expected genuine product link on /shop');

    await cartPage.goto(`${APP_URL}${firstProductHref}`, { waitUntil: 'networkidle' });

    // Intercept and slightly delay POST /cart/items to verify optimistic UI + rollback!
    let delayOnce = true;
    let postRequests = 0;
    await cartPage.route('**/api/v1/cart/items', async (route) => {
      postRequests += 1;
      if (delayOnce) {
        delayOnce = false;
        await new Promise((r) => setTimeout(r, 600));
        await route.continue();
      } else {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Stock limit exceeded during verification test.' }),
        });
      }
    });

    // Rapid double click -> must send ONLY 1 API request AND update UI instantaneously!
    const tStart = Date.now();
    const firstResponsePromise = cartPage.waitForResponse(
      (res) => res.url().includes('/api/v1/cart/items') && res.request().method() === 'POST',
    );
    const addBtn = cartPage.locator('.buy-row button.primary-button').first();
    await addBtn.click();
    // Instant check (< 250ms) before 600ms server delay finishes!
    await cartPage.waitForSelector('.buy-row button.primary-button:has-text("Added to Cart")', { timeout: 250 });
    const instantMs = Date.now() - tStart;
    const badgeCount = await cartPage.locator('.bag span').innerText();
    console.log(`  ✓ Instant optimistic UI feedback in ${instantMs}ms (header bag count: ${badgeCount})`);
    assert.ok(instantMs < 250, `Expected <250ms optimistic UI, took ${instantMs}ms`);
    assert.strictEqual(badgeCount, '1', 'Header bag badge must update optimistically to 1');

    // Second rapid click while in-flight -> deduped
    await addBtn.click();
    await firstResponsePromise;
    await cartPage.waitForTimeout(150);
    assert.strictEqual(postRequests, 1, `Rapid clicks during in-flight must emit only 1 request, emitted ${postRequests}`);

    // Now trigger simulated server rejection -> must roll back optimistic changes!
    await cartPage.fill('input[aria-label="Quantity"]', '2');
    const failedResponsePromise = cartPage.waitForResponse(
      (res) => res.url().includes('/api/v1/cart/items') && res.status() === 422,
    );
    await addBtn.click();
    await failedResponsePromise;
    await cartPage.waitForTimeout(150);
    const badgeAfterRollback = await cartPage.locator('.bag span').innerText();
    const btnTextAfterRollback = await addBtn.innerText();
    console.log(`  ✓ After failed server request -> rolled back count=${badgeAfterRollback}, button="${btnTextAfterRollback}"`);
    assert.strictEqual(badgeAfterRollback, '1', 'Failed request must roll back optimistic header bag count to 1');
    assert.ok(btnTextAfterRollback.toLowerCase().includes('add to cart'), 'Failed request must roll back optimistic button text');

    // Verify cart survives refresh
    await cartPage.unroute('**/api/v1/cart/items');
    await cartPage.reload({ waitUntil: 'networkidle' });
    const countAfterReload = await cartPage.locator('.bag span').innerText();
    assert.strictEqual(countAfterReload, '1', 'Cart must persist across browser reload');
    console.log('  ✓ Cart survived full page reload with count = 1.');

    await cartCtx.close();

    assert.strictEqual(consoleErrors.length, 0, `Unexpected console/page errors: ${consoleErrors.join('; ')}`);
    console.log('\n✓ ALL HERO RESTORATION & CART VERIFICATION CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
