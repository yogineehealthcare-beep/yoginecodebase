import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const APP_URL = 'http://localhost:5173';
const SHOT_DIR =
  'C:/Users/Ramchandra/.gemini/antigravity/brain/68033bdf-cb49-49e9-9eaa-f2cf1ba2bdb5/screenshots/razorpay-checkout';

fs.mkdirSync(SHOT_DIR, { recursive: true });

function wslPhpEval(code) {
  return execFileSync(
    'wsl',
    ['-d', 'Ubuntu', '-u', 'root', '-e', 'bash', '-c', `cd /mnt/e/Projects/yoginee-healthcare/backend && php -r '${code}'`],
    { encoding: 'utf8' },
  ).trim();
}

async function run() {
  // Verify zero secret leakage in production build bundle
  const distAssetsDir = path.resolve('dist/assets');
  if (fs.existsSync(distAssetsDir)) {
    const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
    for (const file of jsFiles) {
      const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
      assert.equal(
        content.includes('l2VjeQSf0Vqyf47i6tM9c103'),
        false,
        `CRITICAL: Razorpay key_secret leaked in ${file}`,
      );
      assert.equal(
        content.includes('RAZORPAY_KEY_SECRET'),
        false,
        `CRITICAL: RAZORPAY_KEY_SECRET identifier leaked in ${file}`,
      );
    }
    console.log('✓ Production JS bundle verified clean of Razorpay secrets.');
  }

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];

  const uniqueSuffix = Date.now().toString().slice(-6);
  const testEmail = `rzp.buyer.${uniqueSuffix}@example.com`;
  const testPass = 'YogineeRzp#2026';
  const adminEmail = `rzp.admin.${uniqueSuffix}@yogineehealthcare.com`;
  const adminPass = `AdmRzp_${uniqueSuffix}!99`;

  wslPhpEval(
    `require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); $a = new App\\Models\\AdminUser(["name"=>"RZP Admin","email"=>"${adminEmail}","password"=>"${adminPass}"]); $a->role="superadmin"; $a->is_active=true; $a->save();`,
  );

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 850 } });
    const page = await context.newPage();

    page.on('pageerror', (e) => errors.push(`PageError: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('401') && !msg.text().includes('422')) {
        errors.push(`ConsoleError: ${msg.text()}`);
      }
    });
    page.on('response', async (res) => {
      if (res.url().includes('/api/v1/orders') || res.url().includes('/payments/razorpay')) {
        const body = await res.text().catch(() => '');
        console.log(`[API ${res.status()}] ${res.url()} => ${body.slice(0, 300)}`);
      }
    });

    // Inject controllable Standard Checkout stub so we can deterministically exercise dismiss -> failure -> retry
    await page.addInitScript(() => {
      window.__rzpCalls = [];
      window.__rzpBehavior = 'dismiss';
      window.Razorpay = class MockStandardRazorpay {
        constructor(options) {
          this.options = options;
          this.handlers = {};
          window.__rzpCalls.push({
            key: options.key,
            amount: options.amount,
            currency: options.currency,
            order_id: options.order_id,
            prefill: options.prefill,
          });
        }
        on(eventName, cb) {
          this.handlers[eventName] = cb;
        }
        open() {
          const mode = window.__rzpBehavior || 'dismiss';
          setTimeout(() => {
            if (mode === 'fail') {
              this.handlers['payment.failed']?.({
                error: {
                  code: 'BAD_REQUEST_ERROR',
                  description: 'Card declined by issuer in Test Mode simulation.',
                  source: 'bank',
                  reason: 'payment_failed',
                  metadata: {
                    order_id: this.options.order_id,
                    payment_id: 'pay_TestSimFail001',
                  },
                },
              });
              this.options.modal?.ondismiss?.();
            } else {
              this.options.modal?.ondismiss?.();
            }
          }, 50);
        }
      };
    });

    // 1. Register customer with phone and saved address
    await page.goto(`${APP_URL}/signup`, { waitUntil: 'networkidle' });
    await page.fill('input[name="name"]', 'Riya Kulkarni');
    await page.fill('input[name="phone"]', '9876543210');
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', testPass);
    await page.fill('input[name="password_confirmation"]', testPass);
    await page.click('button[type="submit"]');
    await page.waitForSelector('h1:has-text("Hello,")');

    // Add item via Buy Now on /shop & open Checkout
    await page.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card .card-btn-buy', { timeout: 15000 });
    await page.locator('.product-card .card-btn-buy').first().click();
    await page.waitForURL('**/checkout**', { timeout: 15000 });
    await page.waitForSelector('input[name="houseNumber"]', { timeout: 15000 });

    // Fill delivery address cleanly
    await page.fill('input[name="name"]', 'Riya Kulkarni');
    await page.fill('input[name="phone"]', '9876543210');
    await page.fill('input[name="houseNumber"]', '45');
    await page.fill('input[name="street"]', 'FC Road');
    await page.fill('input[name="area"]', 'Deccan');
    await page.fill('input[name="city"]', 'Pune');
    await page.selectOption('select[name="state"]', 'Maharashtra');
    await page.fill('input[name="pinCode"]', '411004');

    // Select Razorpay option
    await page.locator('label:has-text("Online Payment (Razorpay)")').click();
    await page.screenshot({ path: path.join(SHOT_DIR, 'checkout-razorpay-selected.png') });

    // Submit -> hits live backend create-order (real Razorpay Test Orders API!) + triggers dismiss
    await page.click('.chk-submit-btn');
    await page.waitForSelector('text=PAYMENT PENDING — CHECKOUT CANCELLED', { timeout: 30000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'checkout-razorpay-cancelled.png') });

    const rzpCall = await page.evaluate(() => window.__rzpCalls[0]);
    assert.ok(rzpCall, 'Expected window.Razorpay to be initialized with backend order options');
    assert.equal(rzpCall.key, 'rzp_test_U7cPGJQp4KerQp', 'Expected Test Mode keyId');
    assert.equal(rzpCall.currency, 'INR', 'Expected INR currency');
    assert.ok(rzpCall.order_id.startsWith('order_'), `Expected real Razorpay order_id, got ${rzpCall.order_id}`);
    assert.equal(rzpCall.prefill?.name, 'Riya Kulkarni');
    assert.equal(rzpCall.prefill?.email, testEmail);
    assert.equal(rzpCall.prefill?.contact, '9876543210');
    console.log(`✓ Real Razorpay Test Order created cleanly via API: ${rzpCall.order_id} (${rzpCall.amount} paise)`);

    // 2. Retry directly from Checkout -> simulate payment.failed
    await page.evaluate(() => {
      window.__rzpBehavior = 'fail';
    });
    await page.click('button:has-text("Retry Razorpay Payment")');
    await page.waitForSelector('text=PAYMENT FAILED', { timeout: 10000 });
    await page.waitForSelector('text=Card declined by issuer in Test Mode simulation.');
    await page.screenshot({ path: path.join(SHOT_DIR, 'checkout-razorpay-failed-retry.png') });

    // Navigate to customer Order Detail and verify Retry + Razorpay metadata appear
    await page.click('button:has-text("View Order Details")');
    await page.waitForSelector('button:has-text("Retry Razorpay Payment")');
    await page.waitForSelector(`text=${rzpCall.order_id}`);
    await page.screenshot({ path: path.join(SHOT_DIR, 'customer-order-detail-failed-retry.png') });
    const createdOrderUrl = page.url();
    const orderIdMatch = createdOrderUrl.match(/\/account\/orders\/(\d+)/);
    assert.ok(orderIdMatch, `Expected numeric order ID in URL, got ${createdOrderUrl}`);
    const orderId = orderIdMatch[1];

    // 3. Place a Cash on Delivery (COD) order to verify existing COD flow remains untouched
    await page.goto(`${APP_URL}/shop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.product-card .card-btn-buy', { timeout: 15000 });
    await page.locator('.product-card .card-btn-buy').first().click();
    await page.waitForURL('**/checkout**', { timeout: 15000 });
    await page.waitForSelector('label:has-text("Cash on Delivery")');
    await page.locator('label:has-text("Cash on Delivery")').click();
    await page.click('.chk-submit-btn');
    await page.waitForSelector('text=Order Placed Successfully', { timeout: 15000 });
    console.log('✓ COD checkout flow works cleanly alongside Razorpay.');

    // 4. Verify Admin Panel shows Razorpay Order ID, Payment Mode, Failed status & Failure reason
    const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 850 } });
    const adminPage = await adminCtx.newPage();
    await adminPage.goto(`${APP_URL}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('input[name="identifier"]', adminEmail);
    await adminPage.fill('input[name="password"]', adminPass);
    await adminPage.click('button[type="submit"]');
    await adminPage.waitForSelector('text=Dashboard Overview', { timeout: 10000 });
    await adminPage.goto(`${APP_URL}/admin/orders/${orderId}`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector(`text=${rzpCall.order_id}`, { timeout: 10000 });
    await adminPage.waitForSelector('text=Payment: Failed');
    await adminPage.waitForSelector('text=Failure reason: Card declined by issuer in Test Mode simulation.');
    await adminPage.screenshot({ path: path.join(SHOT_DIR, 'admin-order-detail-razorpay.png') });
    console.log('✓ Admin order detail shows Razorpay order ID, Test mode, and payment failure reason.');

    assert.equal(errors.length, 0, `Unexpected browser errors:\n${errors.join('\n')}`);
    console.log('ALL RAZORPAY E2E CHECKS PASSED!');
  } finally {
    await browser.close();
    wslPhpEval(
      `require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); App\\Models\\AdminUser::where("email","${adminEmail}")->delete(); $c = App\\Models\\Customer::where("email","${testEmail}")->first(); if($c){ App\\Models\\Order::where("customer_id",$c->id)->delete(); $c->delete(); }`,
    );
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
