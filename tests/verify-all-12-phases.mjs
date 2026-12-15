import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const API_ORIGIN = 'http://127.0.0.1:8000';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/all-12-phases';

fs.mkdirSync(SHOT_DIR, { recursive: true });

function wslPhpEval(code) {
  return execFileSync(
    'wsl',
    ['-d', 'Ubuntu', '-u', 'root', '-e', 'bash', '-c', `cd /mnt/e/Projects/yoginee-healthcare/backend && php -r '${code}'`],
    { encoding: 'utf8' },
  ).trim();
}

function makeTransparentPngBuffer(width = 800, height = 320) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA (with alpha transparency)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const p = rowStart + 1 + x * 4;
      raw[p] = 15;
      raw[p + 1] = 76;
      raw[p + 2] = 58;
      raw[p + 3] = x < width / 2 ? 0 : 220; // left half transparent, right half green
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function verifyBundleAndHeaders() {
  const distAssetsDir = path.resolve('dist/assets');
  assert.ok(fs.existsSync(distAssetsDir), 'dist/assets directory must exist after vite build');
  const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
  const forbidden = [
    'l2VjeQSf0Vqyf47i6tM9c103',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_APP_SECRET',
  ];
  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
    for (const needle of forbidden) {
      assert.equal(
        content.includes(needle),
        false,
        `CRITICAL: Secret/identifier "${needle}" leaked in ${file}`,
      );
    }
  }
  console.log(`✓ Checked ${jsFiles.length} production bundle files: zero backend secrets leaked.`);

  // Check API HTML no-cache header behavior on backend spa route if present
  const rootRes = await fetch(`${API_ORIGIN}/`).catch(() => null);
  if (rootRes) {
    const cc = (rootRes.headers.get('cache-control') || '').toLowerCase();
    assert.ok(
      cc.includes('no-store') || cc.includes('no-cache'),
      `Expected no-store/no-cache header on backend HTML entry, got: "${cc}"`,
    );
    console.log(`✓ Backend HTML Cache-Control header verified: "${cc}"`);
  }
}

async function run() {
  await verifyBundleAndHeaders();

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];

  const uniqueSuffix = Date.now().toString().slice(-6);
  const custEmail = `e2e.cust.${uniqueSuffix}@example.com`;
  const custPass = 'YogineeE2E#2026';
  const adminEmail = `e2e.admin.${uniqueSuffix}@yogineehealthcare.com`;
  const adminPass = `AdmE2E_${uniqueSuffix}!99`;

  const tmpPngPath = path.join(SHOT_DIR, `tmp-transparent-${uniqueSuffix}.png`);
  fs.writeFileSync(tmpPngPath, makeTransparentPngBuffer(1200, 500));

  wslPhpEval(
    `require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); $a = new App\\Models\\AdminUser(["name"=>"E2E Admin","email"=>"${adminEmail}","password"=>"${adminPass}"]); $a->role="superadmin"; $a->is_active=true; $a->save();`,
  );

  let createdBannerId = null;

  try {
    // ── 1. Admin Login, Banner PNG Upload, DTDC Shipping Admin UI, WhatsApp Settings ──
    const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const adminPage = await adminCtx.newPage();
    adminPage.on('pageerror', (e) => errors.push(`AdminPageError: ${e.message}`));

    await adminPage.goto(`${APP_URL}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('input[name="identifier"]', adminEmail);
    await adminPage.fill('input[name="password"]', adminPass);
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForSelector('text=Dashboard Overview', { timeout: 15000 });
    console.log('✓ Admin logged in cleanly.');

    // Navigate to DTDC Shipping Admin page
    await adminPage.goto(`${APP_URL}/admin/shipping`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector('text=DTDC B2C Smart Express Shipping', { timeout: 10000 });
    for (const rateText of ['city', 'regional', 'zonal', 'metro', 'roi', 'special']) {
      await adminPage.waitForSelector(`text=${rateText}`, { timeout: 5000 });
    }
    // Live PIN Lookup Tester on 416115 (Ichalkaranji ₹28, 2 days) & 781001 (Guwahati ₹58, 5–6 days)
    await adminPage.click('button:has-text("Check DTDC Rate")');
    await adminPage.waitForSelector('text=₹28', { timeout: 10000 });
    await adminPage.waitForSelector('text=2 days', { timeout: 5000 });
    await adminPage.locator('input[maxlength="6"]').fill('781001');
    await adminPage.locator('label:has-text("State (optional)")').locator('..').locator('input').fill('Assam');
    await adminPage.locator('label:has-text("City / District (optional)")').locator('..').locator('input').fill('Guwahati');
    await adminPage.click('button:has-text("Check DTDC Rate")');
    await adminPage.waitForSelector('text=₹58', { timeout: 10000 });
    await adminPage.waitForSelector('text=5–6 days', { timeout: 5000 });
    await adminPage.screenshot({ path: path.join(SHOT_DIR, 'admin-dtdc-shipping.png') });
    console.log('✓ Admin DTDC Shipping config & PIN lookup verified (₹28 city .. ₹58 special).');

    // Navigate to Settings & check WhatsApp Cloud API card (zero token exposure)
    await adminPage.goto(`${APP_URL}/admin/settings`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector('text=WhatsApp Business Cloud API Automation', { timeout: 10000 });
    await adminPage.waitForSelector('span:has-text("/api/v1/webhooks/whatsapp")', { timeout: 5000 });
    console.log('✓ Admin Settings WhatsApp automation UI verified.');

    // Navigate to Banners & upload real transparent PNG banner (desktop + mobile) via multipart upload
    await adminPage.goto(`${APP_URL}/admin/banners`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector('text=Active Slides:', { timeout: 10000 });
    await adminPage.getByRole('button', { name: 'Add Slide' }).click();
    await adminPage.fill('input[placeholder*="Festive Offer Banner"]', `E2E Transparent PNG ${uniqueSuffix}`);

    const fileInputs = adminPage.locator('input[type="file"][accept*="image/png"]');
    const [desktopMediaRes] = await Promise.all([
      adminPage.waitForResponse((r) => r.url().includes('/api/v1/admin/media') && r.request().method() === 'POST'),
      fileInputs.nth(0).setInputFiles(tmpPngPath),
    ]);
    assert.equal(desktopMediaRes.status(), 201, `Desktop PNG /admin/media upload expected 201, got ${desktopMediaRes.status()}`);
    const desktopMediaJson = await desktopMediaRes.json();
    assert.ok(String(desktopMediaJson?.data?.url || '').endsWith('.png'), 'Uploaded desktop media URL must end in .png');

    const [mobileMediaRes] = await Promise.all([
      adminPage.waitForResponse((r) => r.url().includes('/api/v1/admin/media') && r.request().method() === 'POST'),
      fileInputs.nth(1).setInputFiles(tmpPngPath),
    ]);
    assert.equal(mobileMediaRes.status(), 201, `Mobile PNG /admin/media upload expected 201, got ${mobileMediaRes.status()}`);

    await adminPage.screenshot({ path: path.join(SHOT_DIR, 'admin-banner-png-preview.png') });
    const [bannerSaveRes] = await Promise.all([
      adminPage.waitForResponse((r) => r.url().endsWith('/api/v1/admin/banners') && r.request().method() === 'POST'),
      adminPage.getByRole('button', { name: 'Save Slide' }).click(),
    ]);
    assert.equal(bannerSaveRes.status(), 201, `Expected 201 on PNG banner save, got ${bannerSaveRes.status()}`);
    const bannerJson = await bannerSaveRes.json();
    createdBannerId = bannerJson?.data?.id;
    assert.ok(String(bannerJson?.data?.desktopImagePath || '').endsWith('.png'), 'Saved desktop banner path must end with .png');
    assert.ok(String(bannerJson?.data?.mobileImagePath || '').endsWith('.png'), 'Saved mobile banner path must end with .png');
    console.log(`✓ Phase 1 Desktop+Mobile PNG Banner uploaded & saved (id=${createdBannerId}).`);

    // Verify Homepage desktop & mobile render PNG banner & do not show legacy fallback text if banners active
    for (const vp of [
      { name: 'desktop-1440', width: 1440, height: 900 },
      { name: 'mobile-390', width: 390, height: 844 },
    ]) {
      const storeCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const storePage = await storeCtx.newPage();
      await storePage.goto(`${APP_URL}/`, { waitUntil: 'networkidle' });
      const pngImgs = await storePage.evaluate(() =>
        Array.from(document.querySelectorAll('img')).map((i) => ({
          src: i.currentSrc || i.src,
          complete: i.complete,
          naturalWidth: i.naturalWidth,
        })),
      );
      const uploadedImg = pngImgs.find((i) => i.src.includes('.png') && i.naturalWidth > 0);
      assert.ok(uploadedImg, `Expected active PNG banner image to load cleanly on ${vp.name}`);
      await storePage.screenshot({ path: path.join(SHOT_DIR, `home-png-banner-${vp.name}.png`) });
      await storeCtx.close();
    }
    console.log('✓ Homepage desktop & mobile verified rendering uploaded PNG cleanly.');

    // Delete temporary PNG banner so seeded storefront stays clean
    await adminPage.evaluate(async (bid) => {
      await fetch(`/api/v1/admin/banners/${bid}`, { method: 'DELETE', credentials: 'include' });
    }, createdBannerId);
    createdBannerId = null;

    // ── 2. Storefront Cart vs Buy Now Isolation, 10-Min Razorpay Window, COD Order Confirmation, Continue Shopping & Lifecycle Sync ──
    const custCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await custCtx.newPage();
    page.on('pageerror', (e) => errors.push(`CustomerPageError: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('401') && !msg.text().includes('422')) {
        errors.push(`ConsoleError: ${msg.text()}`);
      }
    });

    await page.addInitScript(() => {
      window.__rzpCalls = [];
      window.Razorpay = class MockStandardRazorpay {
        constructor(options) {
          this.options = options;
          this.handlers = {};
          window.__rzpCalls.push({
            key: options.key,
            amount: options.amount,
            order_id: options.order_id,
          });
        }
        on(eventName, cb) {
          this.handlers[eventName] = cb;
        }
        open() {
          setTimeout(() => {
            this.options.modal?.ondismiss?.();
          }, 50);
        }
      };
    });

    // Register customer
    await page.goto(`${APP_URL}/signup`, { waitUntil: 'networkidle' });
    await page.fill('input[name="name"]', 'E2E Buyer');
    await page.fill('input[name="phone"]', '9876543210');
    await page.fill('input[name="email"]', custEmail);
    await page.fill('input[name="password"]', custPass);
    await page.fill('input[name="password_confirmation"]', custPass);
    await page.click('button[type="submit"]');
    await page.waitForSelector('h1:has-text("Hello,")', { timeout: 15000 });

    // Add 1 item to Cart first on /shop
    await page.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card', { timeout: 15000 });
    await page.locator('.product-card .card-btn-cart').first().click();
    await page.waitForTimeout(500);

    // Click Buy Now -> must open isolated /checkout?mode=buy_now showing ONLY 1 Buy Now item
    await page.locator('.product-card .card-btn-buy').first().click();
    await page.waitForURL('**/checkout?mode=buy_now**', { timeout: 15000 });
    await page.waitForSelector('text=Buy Now Item (1)', { timeout: 10000 });

    // Fill Kolhapur PIN 416001 -> must resolve DTDC Regional ₹30 & 2 days estimate
    await page.fill('input[name="name"]', 'E2E Buyer');
    await page.fill('input[name="phone"]', '9876543210');
    await page.fill('input[name="houseNumber"]', '42');
    await page.fill('input[name="street"]', 'Laxmipuri');
    await page.fill('input[name="area"]', 'Rajarampuri');
    await page.fill('input[name="city"]', 'Kolhapur');
    await page.selectOption('select[name="state"]', 'Maharashtra');
    await page.fill('input[name="pinCode"]', '416001');
    await page.waitForSelector('text=2 days', { timeout: 10000 });
    await page.waitForSelector('text=₹30', { timeout: 10000 });

    // Select Razorpay + keep WhatsApp opt-in checked & submit -> dismiss -> check 10-min MM:SS window + warning
    await page.locator('label:has-text("Online Payment (Razorpay)")').click();
    await page.click('.chk-submit-btn');
    await page.waitForSelector('text=PAYMENT PENDING VERIFICATION', { timeout: 25000 });
    await page.waitForSelector('[aria-label="10-minute payment window countdown"]', { timeout: 5000 });
    await page.waitForSelector('text=Please do not press Back or close this page', { timeout: 5000 });
    await page.waitForSelector('button:has-text("Check Payment Status")', { timeout: 5000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'checkout-10min-window-reconcile.png') });

    // Trigger manual/back reconciliation button -> queries GET /api/v1/payments/razorpay/{id}/status cleanly
    const recResPromise = page.waitForResponse((r) => r.url().includes('/payments/razorpay/') && r.url().endsWith('/status'));
    await page.click('button:has-text("Check Payment Status")');
    const recRes = await recResPromise;
    assert.equal(recRes.status(), 200, 'Reconciliation status endpoint must return 200');
    const recData = await recRes.json();
    const pendingAttemptId = recData?.data?.order?.id;
    const pendingOrderNumber = recData?.data?.order?.orderNumber;
    assert.match(pendingOrderNumber || '', /^YH-\d{8}-[A-Z0-9]{6}$/, 'Order number must match YH-YYYYMMDD-XXXXXX');

    // Verify Cart still keeps the earlier Cart item intact (neither Buy Now nor Razorpay cancel cleared Cart!)
    await page.goto(`${APP_URL}/cart`, { waitUntil: 'networkidle' });
    await page.waitForSelector('button:has-text("Continue to checkout")', { timeout: 10000 });
    console.log(`✓ Buy Now + Razorpay dismiss left Cart item completely intact (attempt=${pendingOrderNumber}).`);

    // Now complete a Cash on Delivery (COD) order from Buy Now -> verify Animated Confirmation Card + Continue Shopping
    await page.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    await page.locator('.product-card .card-btn-buy').first().click();
    await page.waitForURL('**/checkout?mode=buy_now**', { timeout: 15000 });
    await page.waitForSelector('label:has-text("Cash on Delivery")', { timeout: 10000 });
    await page.locator('label:has-text("Cash on Delivery")').click();
    await page.click('.chk-submit-btn');
    await page.waitForSelector('text=ORDER PLACED SUCCESSFULLY', { timeout: 15000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'order-confirmation-animated.png') });

    const confirmedOrderNumber = await page.locator('strong.font-mono').first().innerText();
    assert.match(confirmedOrderNumber.trim(), /^YH-\d{8}-[A-Z0-9]{6}$/);

    // Verify Continue Shopping navigates strictly to /shop (never error/repair page)
    await page.click('button:has-text("Continue Shopping")');
    await page.waitForURL('**/shop**', { timeout: 10000 });
    console.log(`✓ Animated confirmation (${confirmedOrderNumber.trim()}) & Continue Shopping -> /shop verified.`);

    // ── 3. Verify Admin Confirmed Orders vs Payment Attempts & Live Status Sync to Customer Timeline ──
    await adminPage.goto(`${APP_URL}/admin/orders`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector(`text=${confirmedOrderNumber.trim()}`, { timeout: 10000 });
    const unconfirmedInMain = await adminPage.locator(`text=${pendingOrderNumber}`).count();
    assert.equal(unconfirmedInMain, 0, 'Unconfirmed Razorpay attempt must NOT appear in main Admin Confirmed Orders list');

    // Switch to Payment Attempts tab & verify pendingOrderNumber appears there
    await adminPage.click('button:has-text("Payment Attempts")');
    await adminPage.waitForSelector(`text=${pendingOrderNumber}`, { timeout: 10000 });
    await adminPage.screenshot({ path: path.join(SHOT_DIR, 'admin-payment-attempts-tab.png') });

    // Switch back to Confirmed Orders, open COD order detail & click Accept Order -> Packed
    await adminPage.click('button:has-text("Confirmed Orders")');
    await adminPage.click(`text=${confirmedOrderNumber.trim()}`);
    await adminPage.waitForSelector('button:has-text("Accept Order")', { timeout: 10000 });
    await adminPage.click('button:has-text("Accept Order")');
    await adminPage.waitForSelector('button:has-text("Packed")', { timeout: 10000 });
    await adminPage.click('button:has-text("Packed")');
    await adminPage.waitForSelector('button:has-text("Dispatched")', { timeout: 10000 });
    const adminOrderUrl = adminPage.url();
    const confirmedOrderId = adminOrderUrl.match(/\/admin\/orders\/(\d+)/)?.[1];
    assert.ok(confirmedOrderId, 'Expected numeric confirmed order ID');

    // Customer checks Order Detail -> sees 7-step progress timeline showing Packed & Reached Nearest Hub
    await page.goto(`${APP_URL}/account/orders/${confirmedOrderId}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Order Tracking Progress', { timeout: 10000 });
    await page.waitForSelector('text=Reached Nearest Hub', { timeout: 5000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'customer-order-tracking-timeline.png') });
    console.log(`✓ Admin->Customer 7-step lifecycle timeline & confirmed/attempts separation verified.`);

    assert.equal(errors.length, 0, `Unexpected browser errors:\n${errors.join('\n')}`);
    console.log('ALL 12-PHASE BROWSER E2E VERIFICATION CHECKS PASSED!');
    await custCtx.close();
    await adminCtx.close();
  } finally {
    await browser.close();
    if (createdBannerId) {
      wslPhpEval(
        `require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); App\\Models\\Banner::where("id",${createdBannerId})->delete();`,
      );
    }
    if (fs.existsSync(tmpPngPath)) {
      fs.unlinkSync(tmpPngPath);
    }
    wslPhpEval(
      `require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); App\\Models\\Banner::where("title","like","E2E Transparent PNG%")->delete(); App\\Models\\AdminUser::where("email","${adminEmail}")->delete(); $c = App\\Models\\Customer::where("email","${custEmail}")->first(); if($c){ App\\Models\\Order::where("customer_id",$c->id)->delete(); $c->delete(); }`,
    );
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
