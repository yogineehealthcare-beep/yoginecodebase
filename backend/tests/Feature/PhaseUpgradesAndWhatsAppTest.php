<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Banner;
use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use App\Models\ShippingPinRule;
use App\Models\SiteSetting;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppWebhookEvent;
use App\Services\RazorpayGateway;
use App\Services\ShippingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PhaseUpgradesAndWhatsAppTest extends TestCase
{
    use RefreshDatabase;

    private string $keySecret = 'test_secret_yoginee_razorpay_123';
    private string $webhookSecret = 'test_webhook_secret_yoginee_456';
    private string $waVerifyToken = 'yoginee_wa_verify_test_token';
    private string $waAppSecret = 'yoginee_wa_app_secret_test';

    private Product $product;
    private Product $secondProduct;
    private Customer $customer;
    private AdminUser $admin;
    private object $fakeGateway;

    protected function setUp(): void
    {
        parent::setUp();
        ShippingService::clearCache();

        config([
            'services.razorpay.mode' => 'test',
            'services.razorpay.key_id' => 'rzp_test_U7cPGJQp4KerQp',
            'services.razorpay.key_secret' => $this->keySecret,
            'services.razorpay.webhook_secret' => $this->webhookSecret,
            'services.whatsapp.enabled' => true,
            'services.whatsapp.access_token' => 'test_wa_bearer_token',
            'services.whatsapp.phone_number_id' => '123456789012345',
            'services.whatsapp.verify_token' => $this->waVerifyToken,
            'services.whatsapp.app_secret' => $this->waAppSecret,
            'services.whatsapp.admin_phone' => '919876500001',
        ]);

        $this->fakeGateway = new class extends RazorpayGateway
        {
            public array $fakeOrder = [];
            public array $fakePayment = [];
            public array $fakeOrderPayments = [];
            public ?int $lastCreatedAmountPaise = null;

            public function createOrder(int $amountPaise, string $receipt, array $notes = []): array
            {
                $this->lastCreatedAmountPaise = $amountPaise;

                return array_merge([
                    'id' => 'order_RzpPhaseTest01',
                    'amount' => $amountPaise,
                    'currency' => 'INR',
                    'receipt' => $receipt,
                    'status' => 'created',
                ], $this->fakeOrder);
            }

            public function fetchPayment(string $paymentId): array
            {
                return array_merge([
                    'id' => $paymentId,
                    'order_id' => $this->fakeOrder['id'] ?? 'order_RzpPhaseTest01',
                    'amount' => $this->lastCreatedAmountPaise ?? 27900,
                    'status' => 'captured',
                    'currency' => 'INR',
                    'method' => 'upi',
                ], $this->fakePayment);
            }

            public function fetchOrderPayments(string $razorpayOrderId): array
            {
                return $this->fakeOrderPayments;
            }
        };
        $this->app->instance(RazorpayGateway::class, $this->fakeGateway);

        SiteSetting::create([
            'business_name' => 'Yoginee Healthcare',
            'business_email' => 'care@yoginee.test',
            'business_phone' => '9876543210',
            'business_address' => 'Rajarampuri, Kolhapur',
            'free_shipping_threshold_paise' => 50000,
            'shipping_charge_paise' => 4900,
            'cod_available' => true,
            'cod_charge_paise' => 2500,
            'whatsapp_config' => [
                'enabled' => true,
                'adminPhone' => '919876500001',
                'sendCustomerUpdates' => true,
                'templateLanguage' => 'en',
                'adminOrderTemplate' => '',
                'customerStatusTemplate' => '',
            ],
        ]);

        ShippingService::ensureDefaultsSeeded();

        $category = Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'is_active' => true,
        ]);

        $this->product = Product::create([
            'category_id' => $category->id,
            'name' => 'Yoginee Bhringa Hair Oil',
            'slug' => 'yoginee-bhringa-hair-oil',
            'sku' => 'YOG-BHR-100',
            'description' => 'Botanical scalp oil',
            'mrp_paise' => 39900,
            'price_paise' => 24900,
            'stock' => 25,
            'images' => ['/assets/products/yoginee-bhringa-hair-oil-main.webp'],
            'status' => 'published',
            'is_featured' => true,
        ]);

        $this->secondProduct = Product::create([
            'category_id' => $category->id,
            'name' => 'Yoginee Scalp Serum',
            'slug' => 'yoginee-scalp-serum',
            'sku' => 'YOG-SER-050',
            'description' => 'Concentrated herbal scalp tonic',
            'mrp_paise' => 59900,
            'price_paise' => 44900,
            'stock' => 15,
            'images' => ['/assets/products/yoginee-bhringa-hair-oil-main.webp'],
            'status' => 'published',
        ]);

        $this->customer = Customer::create([
            'name' => 'Asha Kulkarni',
            'email' => 'asha@yoginee.test',
            'phone' => '9876543210',
            'password' => Hash::make('Secret123!'),
        ])->fresh();

        $this->admin = AdminUser::create([
            'name' => 'Dr. Yoginee Admin',
            'email' => 'admin@yoginee.test',
            'password' => Hash::make('AdminPass123!'),
        ]);
        $this->admin->forceFill([
            'role' => 'admin',
            'is_active' => true,
        ])->save();
        $this->admin = $this->admin->fresh();
    }

    private function sampleAddress(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Asha Kulkarni',
            'phone' => '9876543210',
            'email' => 'asha@yoginee.test',
            'houseNumber' => '14',
            'street' => 'Main Road',
            'area' => 'Shahupuri',
            'city' => 'Kolhapur',
            'state' => 'Maharashtra',
            'pinCode' => '416001',
        ], $overrides);
    }

    private function transparentPngFile(string $name = 'hero-banner.png'): UploadedFile
    {
        if (function_exists('imagecreatetruecolor')) {
            $tmp = tempnam(sys_get_temp_dir(), 'png_');
            $im = imagecreatetruecolor(24, 12);
            imagealphablending($im, false);
            imagesavealpha($im, true);
            $transparent = imagecolorallocatealpha($im, 15, 76, 58, 60);
            imagefilledrectangle($im, 0, 0, 23, 11, $transparent);
            imagepng($im, $tmp);
            imagedestroy($im);
            $content = file_get_contents($tmp);
            @unlink($tmp);

            return UploadedFile::fake()->createWithContent($name, (string) $content);
        }

        // Fallback minimal valid 1x1 transparent RGBA PNG bytes
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');

        return UploadedFile::fake()->createWithContent($name, $png);
    }

    private function signRazorpay(string $rzpOrderId, string $rzpPaymentId): string
    {
        return hash_hmac('sha256', $rzpOrderId.'|'.$rzpPaymentId, $this->keySecret);
    }

    private function signWhatsApp(string $rawBody): string
    {
        return 'sha256='.hash_hmac('sha256', $rawBody, $this->waAppSecret);
    }

    // ── PHASE 1: Banner PNG Upload, Transparency, Replace, Delete & Validation ──

    public function test_phase1_admin_banner_png_upload_replace_delete_and_validation_errors(): void
    {
        Storage::fake('public');

        $pngFile = $this->transparentPngFile('transparent-hero.png');

        $createRes = $this->actingAs($this->admin, 'admin')->post('/api/v1/admin/banners', [
            'placement' => 'banner_1',
            'title' => 'PNG Botanical Banner',
            'buttonText' => 'Shop Now',
            'buttonLink' => '/shop',
            'desktopImage' => $pngFile,
        ]);

        $createRes->assertCreated();
        $bannerId = (int) $createRes->json('data.id');
        $desktopPath = (string) $createRes->json('data.desktopImagePath');
        $this->assertStringEndsWith('.png', $desktopPath);
        $relative = ltrim(preg_replace('#^/storage/#', '', $desktopPath), '/');
        Storage::disk('public')->assertExists($relative);

        // Replace desktop image with another PNG
        $replacement = $this->transparentPngFile('replacement-hero.png');
        $updateRes = $this->actingAs($this->admin, 'admin')->post("/api/v1/admin/banners/{$bannerId}", [
            'title' => 'Updated PNG Banner',
            'desktopImage' => $replacement,
        ]);
        $updateRes->assertOk();
        $newPath = (string) $updateRes->json('data.desktopImagePath');
        $this->assertNotEquals($desktopPath, $newPath);
        $this->assertStringEndsWith('.png', $newPath);

        // Delete banner
        $this->actingAs($this->admin, 'admin')
            ->deleteJson("/api/v1/admin/banners/{$bannerId}")
            ->assertNoContent();
        $this->assertNull(Banner::find($bannerId));

        // Reject disguised invalid text file claiming .png
        $badFile = UploadedFile::fake()->createWithContent('fake.png', '<html><script>alert(1)</script></html>');
        $badRes = $this->actingAs($this->admin, 'admin')->postJson('/api/v1/admin/media', [
            'file' => $badFile,
            'folder' => 'banners',
        ]);
        $badRes->assertStatus(422);

        // Missing file must return explicit reason instead of Laravel's generic "The file failed to upload."
        $missingRes = $this->actingAs($this->admin, 'admin')->postJson('/api/v1/admin/media', [
            'folder' => 'banners',
        ]);
        $missingRes->assertStatus(422);
        $this->assertStringContainsString('No file was received', (string) $missingRes->json('errors.file.0'));

        // Simulated PHP UPLOAD_ERR_INI_SIZE must return exact upload_max_filesize detail instead of generic error
        $iniErrTmp = tempnam(sys_get_temp_dir(), 'ini_');
        file_put_contents($iniErrTmp, 'x');
        $iniErrFile = new UploadedFile($iniErrTmp, 'huge.png', 'image/png', UPLOAD_ERR_INI_SIZE, false);
        $iniErrRes = $this->actingAs($this->admin, 'admin')->post('/api/v1/admin/media', [
            'file' => $iniErrFile,
            'folder' => 'banners',
        ], ['Accept' => 'application/json']);
        @unlink($iniErrTmp);
        $iniErrRes->assertStatus(422);
        $this->assertStringContainsString('upload_max_filesize', (string) $iniErrRes->json('errors.file.0'));
        $this->assertStringNotContainsString('The file failed to upload.', (string) $iniErrRes->json('message'));
    }

    // ── PHASE 2 + IMPORTANT CORRECTIONS: DTDC First 500 GM Rates, Estimates & Admin PIN Rules ──

    public function test_phase2_dtdc_first_500g_tariffs_quantity_independence_estimates_and_admin_edits(): void
    {
        $cases = [
            // [pinCode, state, city, expectedTariffCode, expectedShippingPaise, expectedEstimate]
            ['416115', 'Maharashtra', 'Ichalkaranji', 'city', 2800, '2 days'],
            ['416001', 'Maharashtra', 'Kolhapur', 'regional', 3000, '2 days'],
            ['416416', 'Maharashtra', 'Sangli', 'regional', 3000, '2 days'],
            ['415001', 'Maharashtra', 'Satara', 'regional', 3000, '2 days'],
            ['411001', 'Maharashtra', 'Pune', 'regional', 3000, '3–4 days'],
            ['400001', 'Maharashtra', 'Mumbai', 'zonal', 3300, '3–4 days'],
            ['440001', 'Maharashtra', 'Nagpur', 'zonal', 3300, '3–4 days'],
            ['380001', 'Gujarat', 'Ahmedabad', 'zonal', 3300, '5–6 days'],
            ['110001', 'Delhi', 'New Delhi', 'metro', 4600, '5–6 days'],
            ['560001', 'Karnataka', 'Bengaluru', 'metro', 4600, '5–6 days'],
            ['302001', 'Rajasthan', 'Jaipur', 'roi', 4900, '5–6 days'],
            ['781001', 'Assam', 'Guwahati', 'special', 5800, '5–6 days'],
            ['171001', 'Himachal Pradesh', 'Shimla', 'special', 5800, '5–6 days'],
            ['751001', 'Odisha', 'Bhubaneswar', 'special', 5800, '5–6 days'],
        ];

        foreach ($cases as [$pin, $state, $city, $zone, $paise, $estimate]) {
            $res = $this->postJson('/api/v1/shipping/quote', [
                'pinCode' => $pin,
                'state' => $state,
                'city' => $city,
            ]);
            $res->assertOk();
            $this->assertSame($zone, $res->json('data.tariffCode'), "Zone mismatch for PIN {$pin}");
            $this->assertSame($paise, $res->json('data.shippingPaise'), "Rate mismatch for PIN {$pin}");
            $this->assertSame($estimate, $res->json('data.estimatedDelivery'), "Estimate mismatch for PIN {$pin}");
        }

        // Quantity MUST NOT multiply shipping (First 500 GM flat slab only)
        $qty1 = $this->postJson('/api/v1/checkout/preview', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
            'pinCode' => '400001',
            'state' => 'Maharashtra',
            'city' => 'Mumbai',
            'paymentMethod' => 'razorpay',
        ])->assertOk();

        $qty4 = $this->postJson('/api/v1/checkout/preview', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 4]],
            'pinCode' => '400001',
            'state' => 'Maharashtra',
            'city' => 'Mumbai',
            'paymentMethod' => 'razorpay',
        ])->assertOk();

        $this->assertSame(3300, $qty1->json('data.shippingPaise'));
        $this->assertSame(3300, $qty4->json('data.shippingPaise'));

        // Admin updates Metro tariff & adds custom exact PIN override rule
        $this->actingAs($this->admin, 'admin')
            ->patchJson('/api/v1/admin/shipping/tariffs/metro', [
                'first500gPaise' => 5200,
            ])
            ->assertOk()
            ->assertJsonPath('data.first500gPaise', 5200);

        $ruleRes = $this->actingAs($this->admin, 'admin')
            ->postJson('/api/v1/admin/shipping/pin-rules', [
                'pinPattern' => '560099',
                'district' => 'Bengaluru Urban',
                'state' => 'Karnataka',
                'tariffCode' => 'metro',
                'estimateGroup' => 'outside_maharashtra',
                'estimatedDaysLabel' => '5–6 days',
                'priority' => 999,
                'isActive' => true,
            ])
            ->assertCreated();

        $quoteUpdated = $this->postJson('/api/v1/shipping/quote', [
            'pinCode' => '560099',
            'state' => 'Karnataka',
            'city' => 'Bengaluru',
        ])->assertOk();

        $this->assertSame(5200, $quoteUpdated->json('data.shippingPaise'));
        $this->assertSame('560099', $quoteUpdated->json('data.matchedPinPattern'));

        // Cleanup override rule via admin delete
        $this->actingAs($this->admin, 'admin')
            ->deleteJson('/api/v1/admin/shipping/pin-rules/'.$ruleRes->json('data.id'))
            ->assertNoContent();
    }

    // ── PHASE 3, 4 & 12: Admin-Configured Dynamic Prices, Unique Order ID, Buy Now vs Cart Isolation ──

    public function test_phase3_4_12_dynamic_admin_prices_unique_order_id_and_buy_now_vs_cart_isolation(): void
    {
        Http::fake([
            'https://graph.facebook.com/*' => Http::response(['messages' => [['id' => 'wamid.admin.1']]], 200),
        ]);

        // Put secondProduct in customer's cart BEFORE doing a Buy Now on product #1
        $cart = Cart::create(['customer_id' => $this->customer->id]);
        CartItem::create([
            'cart_id' => $cart->id,
            'product_id' => $this->secondProduct->id,
            'quantity' => 1,
            'unit_price_paise' => $this->secondProduct->price_paise,
        ]);

        // Test Price #1: Product ₹249 (24900) + Regional Kolhapur ₹30 (3000) = ₹279 (27900)
        $buyNowOrder = $this->actingAs($this->customer, 'web')->postJson('/api/v1/orders', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
            'shippingAddress' => $this->sampleAddress(['pinCode' => '416001']),
            'paymentMethod' => 'razorpay',
            'checkoutSource' => 'buy_now',
            'whatsappOptIn' => true,
        ])->assertCreated();

        $buyNowId = (int) $buyNowOrder->json('data.id');
        $buyNowNumber = (string) $buyNowOrder->json('data.orderNumber');
        $this->assertMatchesRegularExpression('/^YH-\d{8}-[A-Z0-9]{6}$/', $buyNowNumber);
        $this->assertSame(27900, $buyNowOrder->json('data.totalPaise'));
        $this->assertFalse($buyNowOrder->json('data.isConfirmed'));

        // Create & verify Razorpay order for Price #1
        $rzp1 = $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $buyNowId,
        ])->assertOk();
        $this->assertSame(27900, $rzp1->json('data.amountPaise'));
        $this->assertSame(27900, $this->fakeGateway->lastCreatedAmountPaise);
        $this->assertNotEquals($buyNowNumber, $rzp1->json('data.razorpayOrderId'));

        $this->fakeGateway->fakePayment = ['order_id' => $rzp1->json('data.razorpayOrderId'), 'status' => 'captured'];
        $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $buyNowId,
            'razorpay_order_id' => $rzp1->json('data.razorpayOrderId'),
            'razorpay_payment_id' => 'pay_PhasePrice1',
            'razorpay_signature' => $this->signRazorpay($rzp1->json('data.razorpayOrderId'), 'pay_PhasePrice1'),
        ])->assertOk()->assertJsonPath('data.order.isConfirmed', true);

        // Cart item (secondProduct) MUST still remain untouched because checkoutSource was buy_now
        $this->assertSame(1, $cart->items()->count());
        $this->assertSame($this->secondProduct->id, $cart->items()->first()->product_id);

        // Now Admin updates Product #1 price in DB from ₹249 (24900) to ₹299 (29900)
        $this->actingAs($this->admin, 'admin')->patchJson("/api/v1/admin/products/{$this->product->id}", [
            'pricePaise' => 29900,
        ])->assertOk();

        // Add Product #1 to Cart too (now Cart has both Product #1 and secondProduct)
        CartItem::create([
            'cart_id' => $cart->id,
            'product_id' => $this->product->id,
            'quantity' => 1,
            'unit_price_paise' => 29900,
        ]);

        // Unconfirmed Razorpay Cart order MUST NOT clear Cart yet!
        $this->fakeGateway->fakeOrder = ['id' => 'order_RzpPhaseTest02'];
        $cartOrder = $this->actingAs($this->customer, 'web')->postJson('/api/v1/orders', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
            'shippingAddress' => $this->sampleAddress(['pinCode' => '416001']),
            'paymentMethod' => 'razorpay',
            'checkoutSource' => 'cart',
        ])->assertCreated();

        $cartOrderId = (int) $cartOrder->json('data.id');
        // Updated Admin price ₹299 (29900) + Kolhapur ₹30 (3000) = ₹329 (32900)
        $this->assertSame(32900, $cartOrder->json('data.totalPaise'));
        $this->assertNotEquals($buyNowNumber, $cartOrder->json('data.orderNumber'));
        // Still both items in cart before payment confirmation!
        $this->assertSame(2, $cart->items()->count());

        $rzp2 = $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $cartOrderId,
        ])->assertOk();
        $this->assertSame(32900, $rzp2->json('data.amountPaise'));

        // Verify payment confirms order and clears ONLY Product #1, leaving secondProduct in Cart
        $this->fakeGateway->fakePayment = ['order_id' => 'order_RzpPhaseTest02', 'status' => 'captured'];
        $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $cartOrderId,
            'razorpay_order_id' => 'order_RzpPhaseTest02',
            'razorpay_payment_id' => 'pay_PhasePrice2',
            'razorpay_signature' => $this->signRazorpay('order_RzpPhaseTest02', 'pay_PhasePrice2'),
        ])->assertOk();

        $remainingIds = $cart->items()->pluck('product_id')->all();
        $this->assertSame([$this->secondProduct->id], $remainingIds);
    }

    // ── PHASE 5 & 6: Razorpay Reconciliation on Back/Timer End & Confirmed-Only Admin Dashboard ──

    public function test_phase5_6_razorpay_reconciliation_and_confirmed_vs_attempts_filtering(): void
    {
        Http::fake([
            'https://graph.facebook.com/*' => Http::response(['messages' => [['id' => 'wamid.reconcile.1']]], 200),
        ]);

        // 1. Failed / Pending Razorpay attempt (e.g. customer pressed Back or closed modal)
        $attemptOrderRes = $this->actingAs($this->customer, 'web')->postJson('/api/v1/orders', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
            'shippingAddress' => $this->sampleAddress(['pinCode' => '416001']),
            'paymentMethod' => 'razorpay',
            'checkoutSource' => 'cart',
        ])->assertCreated();
        $attemptOrderId = (int) $attemptOrderRes->json('data.id');

        $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $attemptOrderId,
        ])->assertOk();

        // While uncaptured, Admin main orders & dashboard EXCLUDE this attempt; Payment Attempts INCLUDES it!
        $adminOrdersBefore = $this->actingAs($this->admin, 'admin')
            ->getJson('/api/v1/admin/orders')
            ->assertOk();
        $this->assertCount(0, $adminOrdersBefore->json('data'));

        $adminDashBefore = $this->actingAs($this->admin, 'admin')
            ->getJson('/api/v1/admin/dashboard')
            ->assertOk();
        $this->assertSame(0, $adminDashBefore->json('data.totalOrders'));

        $attemptsRes = $this->actingAs($this->admin, 'admin')
            ->getJson('/api/v1/admin/payment-attempts')
            ->assertOk();
        $this->assertCount(1, $attemptsRes->json('data'));

        // Reconcile while Razorpay reports no captured payment yet -> remains pending (not auto-failed)
        $this->fakeGateway->fakeOrderPayments = [];
        $pendingRec = $this->actingAs($this->customer, 'web')
            ->getJson("/api/v1/payments/razorpay/{$attemptOrderId}/status")
            ->assertOk();
        $this->assertSame('pending', $pendingRec->json('data.status'));
        $this->assertFalse($pendingRec->json('data.order.isConfirmed'));

        // Now Razorpay reports payment captured -> Reconciliation confirms & fires Admin WhatsApp alert once!
        $this->fakeGateway->fakeOrderPayments = [[
            'id' => 'pay_Reconciled999',
            'order_id' => 'order_RzpPhaseTest01',
            'amount' => 27900,
            'currency' => 'INR',
            'status' => 'captured',
            'method' => 'upi',
        ]];
        $capturedRec = $this->actingAs($this->customer, 'web')
            ->getJson("/api/v1/payments/razorpay/{$attemptOrderId}/status")
            ->assertOk();
        $this->assertSame('captured', $capturedRec->json('data.status'));
        $this->assertTrue($capturedRec->json('data.order.isConfirmed'));

        // Create one COD order -> confirmed immediately with COD / pending payment
        $this->actingAs($this->customer, 'web')->postJson('/api/v1/orders', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
            'shippingAddress' => $this->sampleAddress(['pinCode' => '416115', 'city' => 'Ichalkaranji']),
            'paymentMethod' => 'cod',
            'checkoutSource' => 'buy_now',
        ])->assertCreated()
            ->assertJsonPath('data.isConfirmed', true)
            ->assertJsonPath('data.paymentMethod', 'cod')
            ->assertJsonPath('data.paymentStatus', 'pending');

        // Main Admin Orders now sees BOTH confirmed orders (reconciled Razorpay + COD), zero attempts left!
        $this->actingAs($this->admin, 'admin')->getJson('/api/v1/admin/orders')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->actingAs($this->admin, 'admin')->getJson('/api/v1/admin/payment-attempts')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    // ── PHASES 8, 9, 10: WhatsApp Signed Webhooks, Staged Button Menus, Opt-in Customer Alerts & Dashboard Sync ──

    public function test_phases8_to_10_whatsapp_webhooks_staged_menus_decline_refund_flag_and_dashboard_sync(): void
    {
        Http::fake([
            'https://graph.facebook.com/*' => Http::response(['messages' => [['id' => 'wamid.out.1']]], 200),
        ]);

        // 1. Webhook GET verification
        $this->get("/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token={$this->waVerifyToken}&hub.challenge=987654")
            ->assertOk()
            ->assertSeeText('987654');

        $this->get('/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=111')
            ->assertStatus(403);

        // 2. Create two confirmed paid orders: one WITH WhatsApp opt-in, one WITHOUT opt-in
        $orderOptIn = $this->createPaidOrder(true);
        $orderNoOptIn = $this->createPaidOrder(false);

        // 3. Forged signature rejected (401)
        $forgedPayload = json_encode(['entry' => []]);
        $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=deadbeef'],
            $forgedPayload,
        )->assertStatus(401);

        // 4. Unauthorized sender phone rejected safely without changing order
        $unauthBody = $this->waButtonWebhookBody('wamid.unauth.1', '919999999999', "order:{$orderOptIn->id}:accept");
        $this->postSignedWaWebhook($unauthBody)
            ->assertOk()
            ->assertJsonPath('processed', 1);
        $this->assertSame('placed', $orderOptIn->fresh()->fulfillment_status);
        $this->assertSame('rejected', WhatsAppWebhookEvent::where('message_id', 'wamid.unauth.1')->first()->processing_status);

        // 5. Authorized admin clicks Accept on opted-in order -> status accepted, Menu 1 sent, customer message sent
        $acceptBody = $this->waButtonWebhookBody('wamid.accept.1', '919876500001', "order:{$orderOptIn->id}:accept");
        $this->postSignedWaWebhook($acceptBody)
            ->assertOk()
            ->assertJsonPath('processed', 1);

        // Duplicate wamid ignored idempotently
        $this->postSignedWaWebhook($acceptBody)
            ->assertOk()
            ->assertJsonPath('duplicates', 1);

        $orderOptIn->refresh();
        $this->assertSame('accepted', $orderOptIn->fulfillment_status);
        $this->assertSame('whatsapp_admin', $orderOptIn->last_status_actor_type);

        // Opt-in customer DID receive an 'accepted' outbound customer message containing exact acceptance phrasing
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'order_id' => $orderOptIn->id,
            'recipient_role' => 'customer',
            'template_or_action' => 'customer_accepted',
            'status' => 'sent',
        ]);

        // Accept non-opt-in order via WhatsApp -> order accepted, NO customer message dispatched!
        $acceptNoOptInBody = $this->waButtonWebhookBody('wamid.accept.2', '919876500001', "order:{$orderNoOptIn->id}:accept");
        $this->postSignedWaWebhook($acceptNoOptInBody)->assertOk();
        $this->assertSame(0, WhatsAppMessageLog::where('order_id', $orderNoOptIn->id)->where('recipient_role', 'customer')->count());

        // 6. Staged progression: Packed -> Dispatched -> More Statuses (Menu 2) -> Reached Nearest Hub -> Out for Delivery -> Delivered
        foreach ([
            ['wamid.packed.1', "order:{$orderOptIn->id}:packed", 'packed'],
            ['wamid.disp.1', "order:{$orderOptIn->id}:dispatched", 'dispatched'],
            ['wamid.more.1', "order:{$orderOptIn->id}:menu:more", 'dispatched'],
            ['wamid.hub.1', "order:{$orderOptIn->id}:reached_nearest_hub", 'reached_nearest_hub'],
            ['wamid.ofd.1', "order:{$orderOptIn->id}:out_for_delivery", 'out_for_delivery'],
            ['wamid.deliv.1', "order:{$orderOptIn->id}:delivered", 'delivered'],
        ] as [$wamid, $btnId, $expectedStatus]) {
            $this->postSignedWaWebhook($this->waButtonWebhookBody($wamid, '919876500001', $btnId))->assertOk();
            $this->assertSame($expectedStatus, $orderOptIn->fresh()->fulfillment_status);
        }

        // Menu 2 should have been logged cleanly
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'order_id' => $orderOptIn->id,
            'recipient_role' => 'admin',
            'template_or_action' => 'status_menu_2',
        ]);

        // 7. Prepaid order Decline via Admin Dashboard -> flags refund_status = requested & notifies customer accurately
        $orderDecline = $this->createPaidOrder(true);
        $this->actingAs($this->admin, 'admin')
            ->patchJson("/api/v1/admin/orders/{$orderDecline->id}/status", [
                'status' => 'declined',
                'note' => 'Out of stock in batch',
            ])
            ->assertOk()
            ->assertJsonPath('data.fulfillmentStatus', 'declined')
            ->assertJsonPath('data.refundStatus', 'requested');

        $this->assertStringContainsString('refund', strtolower((string) $orderDecline->fresh()->refund_note));
        Http::assertSent(function ($req) {
            $body = (string) ($req['text']['body'] ?? '');

            return str_contains($body, 'refund processing');
        });
    }

    private function createPaidOrder(bool $whatsappOptIn): Order
    {
        $res = $this->actingAs($this->customer, 'web')->postJson('/api/v1/orders', [
            'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
            'shippingAddress' => $this->sampleAddress(['pinCode' => '416001']),
            'paymentMethod' => 'razorpay',
            'checkoutSource' => 'buy_now',
            'whatsappOptIn' => $whatsappOptIn,
        ])->assertCreated();

        $orderId = (int) $res->json('data.id');
        $rzpOrderId = 'order_RzpWa'.uniqid();
        $this->fakeGateway->fakeOrder = ['id' => $rzpOrderId];
        $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $orderId,
        ])->assertOk();

        $payId = 'pay_Wa'.uniqid();
        $this->fakeGateway->fakePayment = ['order_id' => $rzpOrderId, 'status' => 'captured'];
        $this->actingAs($this->customer, 'web')->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $orderId,
            'razorpay_order_id' => $rzpOrderId,
            'razorpay_payment_id' => $payId,
            'razorpay_signature' => $this->signRazorpay($rzpOrderId, $payId),
        ])->assertOk();

        return Order::findOrFail($orderId);
    }

    private function waButtonWebhookBody(string $wamid, string $fromPhone, string $buttonId): string
    {
        return json_encode([
            'object' => 'whatsapp_business_account',
            'entry' => [[
                'changes' => [[
                    'value' => [
                        'messages' => [[
                            'from' => $fromPhone,
                            'id' => $wamid,
                            'type' => 'interactive',
                            'interactive' => [
                                'type' => 'button_reply',
                                'button_reply' => [
                                    'id' => $buttonId,
                                    'title' => 'Action',
                                ],
                            ],
                        ]],
                    ],
                ]],
            ]],
        ], JSON_THROW_ON_ERROR);
    }

    private function postSignedWaWebhook(string $rawBody)
    {
        return $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => $this->signWhatsApp($rawBody),
            ],
            $rawBody,
        );
    }
}
