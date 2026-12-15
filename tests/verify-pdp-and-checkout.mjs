import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/pdp-and-checkout';

fs.mkdirSync(SHOT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: '320px', width: 320, height: 700, mobile: true },
  { name: '360px', width: 360, height: 800, mobile: true },
  { name: '390px', width: 390, height: 844, mobile: true },
  { name: '430px', width: 430, height: 932, mobile: true },
  { name: '768px', width: 768, height: 1024, mobile: false },
  { name: '1024px', width: 1024, height: 768, mobile: false },
  { name: '1366px', width: 1366, height: 768, mobile: false },
  { name: '1440px', width: 1440, height: 900, mobile: false },
];

async function run() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const consoleErrors = [];

  try {
    // 1. Discover real published product from /shop
    const probeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const probePage = await probeCtx.newPage();
    await probePage.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    const productPath = await probePage.locator('a.product-image').first().getAttribute('href');
    assert.ok(productPath, 'Expected product href on /shop');
    await probeCtx.close();
    const productUrl = `${APP_URL}${productPath}`;

    // 2. Verify Mobile & Desktop PDP across all 8 required viewports
    console.log('--- PART 1: Product Detail Page Across 8 Viewports ---');
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => consoleErrors.push(`[PDP ${vp.name}] ${e.message}`));

      await page.goto(productUrl, { waitUntil: 'networkidle' });

      const pdpMetrics = await page.evaluate((vh) => {
        const title = document.querySelector('.pdp-title');
        const mainImg = document.querySelector('.pdp-main-image');
        const priceEl = document.querySelector('.pdp-price-block .price');
        const sticky = document.querySelector('.pdp-mobile-sticky-bar');
        const stickyStyle = sticky ? getComputedStyle(sticky) : null;
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          titleText: title?.textContent?.trim() ?? '',
          titleBottom: title ? Math.round(title.getBoundingClientRect().bottom) : 9999,
          priceTop: priceEl ? Math.round(priceEl.getBoundingClientRect().top) : 9999,
          imgObjectFit: mainImg ? getComputedStyle(mainImg).objectFit : '',
          stickyDisplay: stickyStyle?.display ?? 'none',
          stickyBottom: sticky ? Math.round(sticky.getBoundingClientRect().bottom) : -1,
          inFirstViewport: (priceEl ? priceEl.getBoundingClientRect().top : 9999) < vh,
        };
      }, vp.height);

      assert.strictEqual(pdpMetrics.overflow, false, `PDP horizontal overflow at ${vp.name}`);
      assert.strictEqual(pdpMetrics.imgObjectFit, 'contain', `PDP image must use object-fit: contain at ${vp.name}`);
      assert.ok(pdpMetrics.titleText.length > 5, `PDP title missing at ${vp.name}`);

      if (vp.mobile) {
        assert.strictEqual(pdpMetrics.stickyDisplay, 'flex', `Sticky mobile bar must show at ${vp.name}`);
        assert.ok(
          pdpMetrics.inFirstViewport,
          `Selling price (top=${pdpMetrics.priceTop}) must appear inside initial mobile viewport (${vp.height}) at ${vp.name}`,
        );
        // Capture initial mobile viewport screenshot + scrolled screenshot confirming sticky bar stays pinned
        if (vp.name === '390px' || vp.name === '320px') {
          await page.screenshot({ path: path.join(SHOT_DIR, `pdp-${vp.name}-top.png`), fullPage: false });
          await page.evaluate(() => window.scrollTo(0, 750));
          await page.waitForTimeout(200);
          const stickyAfterScroll = await page.evaluate((vh) => {
            const r = document.querySelector('.pdp-mobile-sticky-bar')?.getBoundingClientRect();
            return r ? r.height > 30 && r.bottom <= vh + 2 && r.top >= vh - 120 : false;
          }, vp.height);
          assert.strictEqual(stickyAfterScroll, true, `Sticky bar must stay visible while scrolling at ${vp.name}`);
          if (vp.name === '390px') {
            await page.screenshot({ path: path.join(SHOT_DIR, `pdp-${vp.name}-scrolled.png`), fullPage: false });
          }
        }
      } else {
        assert.strictEqual(pdpMetrics.stickyDisplay, 'none', `Sticky mobile bar must stay hidden at ${vp.name}`);
      }
      console.log(`  ✓ PDP [${vp.name}] passed`);
      await ctx.close();
    }

    // Verify interactive Add to Cart + Buy Now on Mobile 390px -> navigates cleanly to /checkout
    const flowCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const flowPage = await flowCtx.newPage();
    await flowPage.goto(productUrl, { waitUntil: 'networkidle' });
    await flowPage.click('.pdp-mobile-cart-btn');
    await flowPage.waitForTimeout(300);
    assert.strictEqual(await flowPage.locator('.bag span').innerText(), '1', 'Mobile Add to Cart updates bag count');
    await flowPage.click('.pdp-mobile-buy-btn');
    await flowPage.waitForURL('**/checkout', { timeout: 5000 });
    console.log('  ✓ Mobile sticky Add to Cart + Buy Now -> /checkout passed');
    await flowCtx.close();

    // 3. Verify Redesigned Checkout Page across all 8 Viewports + Coupon + COD/Razorpay Flow
    console.log('\n--- PART 2: Checkout Redesign Across 8 Viewports & Interactive Order ---');
    const mockCustomer = {
      id: '99',
      name: 'Meera Kulkarni',
      email: 'meera.verify@example.com',
      phone: '9876543210',
      emailVerifiedAt: '2026-11-28T00:00:00Z',
      hasPassword: true,
      googleConnected: false,
      addresses: [
        {
          id: '10',
          name: 'Meera Kulkarni',
          phone: '9876543210',
          email: 'meera.verify@example.com',
          houseNumber: 'Flat 4B',
          street: 'College Road',
          area: 'Tilakwadi',
          city: 'Belagavi',
          state: 'Karnataka',
          pinCode: '590006',
          isDefault: true,
        },
      ],
      createdAt: '2026-11-28T00:00:00Z',
      updatedAt: '2026-11-28T00:00:00Z',
    };

    const installCheckoutRoutes = async (page, state) => {
      await page.route('**/api/v1/auth/session', (r) => r.fulfill({ json: { data: mockCustomer } }));
      await page.route('**/api/v1/cart', (r) => r.fulfill({ json: { data: state.cart } }));
      await page.route('**/api/v1/cart/revalidate', (r) => r.fulfill({ json: { data: state.cart } }));
      await page.route('**/api/v1/cart/items/*', async (r) => {
        if (r.request().method() === 'PATCH') {
          const body = r.request().postDataJSON();
          state.cart.items[0].quantity = Math.max(1, Number(body.quantity || 1));
          state.cart.subtotalPaise = state.cart.items[0].pricePaise * state.cart.items[0].quantity;
          state.cart.shippingPaise = state.cart.subtotalPaise >= 49900 ? 0 : 4900;
          state.cart.couponDiscountPaise = state.cart.couponCode
            ? Math.round(state.cart.subtotalPaise * 0.1)
            : 0;
          state.cart.totalPaise = Math.max(
            0,
            state.cart.subtotalPaise - state.cart.couponDiscountPaise + state.cart.shippingPaise,
          );
          return r.fulfill({ json: { data: state.cart } });
        }
        return r.continue();
      });
      await page.route('**/api/v1/cart/coupon', async (r) => {
        if (r.request().method() === 'POST') {
          const body = r.request().postDataJSON();
          const code = String(body.code || '').toUpperCase();
          if (code === 'EXPIRED99') {
            return r.fulfill({
              status: 422,
              json: { message: 'This coupon has expired.' },
            });
          }
          if (code === 'WELCOME10') {
            state.cart.couponCode = 'WELCOME10';
            state.cart.couponDiscountPaise = Math.round(state.cart.subtotalPaise * 0.1);
            state.cart.totalPaise = Math.max(
              0,
              state.cart.subtotalPaise - state.cart.couponDiscountPaise + state.cart.shippingPaise,
            );
            return r.fulfill({ json: { data: state.cart } });
          }
          return r.fulfill({ status: 422, json: { message: 'Invalid coupon code.' } });
        }
        if (r.request().method() === 'DELETE') {
          state.cart.couponCode = null;
          state.cart.couponDiscountPaise = 0;
          state.cart.totalPaise = state.cart.subtotalPaise + state.cart.shippingPaise;
          return r.fulfill({ json: { data: state.cart } });
        }
        return r.continue();
      });
      await page.route('**/api/v1/checkout/validate', (r) =>
        r.fulfill({
          json: {
            data: { valid: true, cart: state.cart, errors: [], priceChanged: false },
          },
        }),
      );
      await page.route('**/api/v1/orders', async (r) => {
        if (r.request().method() === 'POST') {
          state.orderCount += 1;
          const payload = r.request().postDataJSON();
          const order = {
            id: '501',
            orderNumber: 'YH20261203VERIFY',
            customerId: '99',
            items: state.cart.items,
            subtotalPaise: state.cart.subtotalPaise,
            shippingPaise: state.cart.shippingPaise,
            codChargePaise: 0,
            couponCode: state.cart.couponCode,
            couponDiscountPaise: state.cart.couponDiscountPaise,
            totalPaise: state.cart.totalPaise,
            paymentMethod: payload.paymentMethod,
            paymentStatus: 'pending',
            refundStatus: 'none',
            fulfillmentStatus: 'placed',
            statusHistory: [],
            shippingAddress: payload.shippingAddress,
            createdAt: '2026-12-03T00:00:00Z',
            updatedAt: '2026-12-03T00:00:00Z',
          };
          state.cart.items = [];
          return r.fulfill({ status: 201, json: { data: order } });
        }
        return r.continue();
      });
    };

    for (const vp of VIEWPORTS) {
      const state = {
        orderCount: 0,
        cart: {
          items: [
            {
              id: 'item-1',
              productId: '1',
              variantId: '155',
              quantity: 1,
              pricePaise: 24900,
              mrpPaise: 30000,
            },
          ],
          couponCode: null,
          couponDiscountPaise: 0,
          subtotalPaise: 24900,
          shippingPaise: 4900,
          totalPaise: 29800,
        },
      };

      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => consoleErrors.push(`[Checkout ${vp.name}] ${e.message}`));
      await installCheckoutRoutes(page, state);

      await page.goto(`${APP_URL}/checkout`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.chk-grid', { timeout: 5000 });

      const chkMetrics = await page.evaluate(() => {
        const left = document.querySelector('.chk-card-address');
        const right = document.querySelector('.chk-card-summary');
        const sticky = document.querySelector('.chk-mobile-sticky-bar');
        const desktopBtn = document.querySelector('.chk-submit-btn');
        if (!left || !right) return { missing: true };
        const lr = left.getBoundingClientRect();
        const rr = right.getBoundingClientRect();
        return {
          missing: false,
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          leftLeft: Math.round(lr.left),
          rightLeft: Math.round(rr.left),
          stickyDisplay: sticky ? getComputedStyle(sticky).display : 'none',
          desktopBtnDisplay: desktopBtn ? getComputedStyle(desktopBtn).display : 'none',
        };
      });

      assert.strictEqual(chkMetrics.missing, false, `Checkout cards missing at ${vp.name}`);
      assert.strictEqual(chkMetrics.overflow, false, `Checkout horizontal overflow at ${vp.name}`);

      if (vp.width >= 1024) {
        assert.ok(
          chkMetrics.rightLeft > chkMetrics.leftLeft + 150,
          `Desktop checkout must use two columns at ${vp.name} (${chkMetrics.leftLeft} vs ${chkMetrics.rightLeft})`,
        );
        assert.strictEqual(chkMetrics.stickyDisplay, 'none');
      } else if (vp.mobile) {
        assert.strictEqual(
          chkMetrics.stickyDisplay,
          'flex',
          `Mobile checkout sticky bottom bar must display at ${vp.name}`,
        );
      }

      if (['1440px', '1366px', '1024px', '768px', '390px', '320px'].includes(vp.name)) {
        await page.screenshot({ path: path.join(SHOT_DIR, `checkout-${vp.name}.png`), fullPage: false });
      }
      console.log(`  ✓ Checkout [${vp.name}] passed`);
      await ctx.close();
    }

    // 4. Test Invalid Coupon Error + Valid WELCOME10 Apply + Total Change + COD Order + Double-Submit Lock
    const orderCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const orderPage = await orderCtx.newPage();
    const orderState = {
      orderCount: 0,
      cart: {
        items: [
          {
            id: 'item-1',
            productId: '1',
            variantId: '155',
            quantity: 1,
            pricePaise: 24900,
            mrpPaise: 30000,
          },
        ],
        couponCode: null,
        couponDiscountPaise: 0,
        subtotalPaise: 24900,
        shippingPaise: 4900,
        totalPaise: 29800,
      },
    };
    await installCheckoutRoutes(orderPage, orderState);
    await orderPage.goto(`${APP_URL}/checkout`, { waitUntil: 'networkidle' });

    // Invalid expired coupon returns clear error banner
    await orderPage.fill('input[aria-label="Coupon code"]', 'EXPIRED99');
    await orderPage.click('.chk-coupon-apply-btn');
    await orderPage.waitForSelector('.chk-coupon-error', { timeout: 3000 });
    assert.ok((await orderPage.locator('.chk-coupon-error').innerText()).includes('expired'));

    // Apply WELCOME10 -> updates total (298 -> 273) & reveals savings banner
    await orderPage.fill('input[aria-label="Coupon code"]', 'WELCOME10');
    await orderPage.click('.chk-coupon-apply-btn');
    await orderPage.waitForSelector('.chk-coupon-applied-box', { timeout: 3000 });
    const updatedTotal = await orderPage.locator('.chk-summary-total strong').innerText();
    assert.strictEqual(updatedTotal, '₹273', `Expected ₹273 after WELCOME10, got ${updatedTotal}`);

    // Change address button opens address form cleanly
    await orderPage.click('.chk-change-btn');
    await orderPage.waitForSelector('.chk-saved-grid', { timeout: 2000 });

    // Rapid double click Place COD Order -> creates ONLY 1 order!
    const submitBtn = orderPage.locator('.chk-submit-btn');
    await Promise.all([submitBtn.click(), submitBtn.click()]);
    await orderPage.waitForSelector('h1:has-text("Order Placed Successfully")', { timeout: 5000 });
    assert.strictEqual(orderState.orderCount, 1, `Duplicate order prevented: count=${orderState.orderCount}`);
    console.log('  ✓ Checkout invalid/valid coupon, total update, Change Address & single-submit COD order passed');
    await orderCtx.close();

    assert.strictEqual(consoleErrors.length, 0, `Unexpected console/page errors: ${consoleErrors.join('; ')}`);
    console.log('\n✓ ALL MOBILE PDP & CHECKOUT REDESIGN ACCEPTANCE CRITERIA PASSED!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
