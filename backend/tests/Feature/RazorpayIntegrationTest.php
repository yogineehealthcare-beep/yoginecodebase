<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use App\Models\RazorpayWebhookEvent;
use App\Models\SiteSetting;
use App\Services\RazorpayGateway;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class RazorpayIntegrationTest extends TestCase
{
    use RefreshDatabase;

    private string $keySecret = 'test_secret_yoginee_razorpay_123';
    private string $webhookSecret = 'test_webhook_secret_yoginee_456';

    private Product $product;
    private Customer $customer;
    private AdminUser $admin;
    private object $fakeGateway;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.razorpay.mode' => 'test',
            'services.razorpay.key_id' => 'rzp_test_U7cPGJQp4KerQp',
            'services.razorpay.key_secret' => $this->keySecret,
            'services.razorpay.webhook_secret' => $this->webhookSecret,
        ]);

        $this->fakeGateway = new class extends RazorpayGateway
        {
            public array $fakeOrder = [];
            public array $fakePayment = [];

            public function createOrder(int $amountPaise, string $receipt, array $notes = []): array
            {
                return array_merge([
                    'id' => 'order_RzpTest001',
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
                    'order_id' => $this->fakeOrder['id'] ?? 'order_RzpTest001',
                    'status' => 'captured',
                    'currency' => 'INR',
                    'method' => 'upi',
                ], $this->fakePayment);
            }
        };
        $this->app->instance(RazorpayGateway::class, $this->fakeGateway);

        SiteSetting::create([
            'business_name' => 'Yoginee Healthcare',
            'business_email' => 'care@yoginee.test',
            'business_phone' => '9876543210',
            'business_address' => '21 Botanical Lane, Pune 411001',
            'free_shipping_threshold_paise' => 50000,
            'shipping_charge_paise' => 4900,
            'cod_available' => true,
            'cod_charge_paise' => 2500,
        ]);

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
            'price_paise' => 29900,
            'stock' => 10,
            'images' => ['/assets/products/yoginee-bhringa-hair-oil-main.webp'],
            'status' => 'published',
            'is_featured' => true,
        ]);

        Coupon::create([
            'code' => 'YOG10',
            'discount_type' => 'percentage',
            'discount_value' => 10,
            'min_order_paise' => 10000,
            'max_discount_paise' => 5000,
            'start_date' => now()->subDay(),
            'expiry_date' => now()->addMonth(),
            'usage_limit' => 100,
            'used_count' => 0,
            'is_active' => true,
        ]);

        $this->customer = Customer::create([
            'name' => 'Ananya Deshmukh',
            'email' => 'ananya@example.com',
            'phone' => '9876543210',
            'password' => Hash::make('StrongPass123!'),
        ]);

        $this->admin = AdminUser::create([
            'name' => 'Store Admin',
            'email' => 'admin@yoginee.test',
            'password' => Hash::make('AdminPass123!'),
            'role' => 'owner',
        ]);
    }

    private function statefulHeaders(): array
    {
        return [
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ];
    }

    private function loginCustomer(): void
    {
        $headers = $this->statefulHeaders();
        $this->withHeaders($headers)->get('/sanctum/csrf-cookie')->assertStatus(204);
        $this->withHeaders($headers)->postJson('/api/v1/auth/login', [
            'email' => $this->customer->email,
            'password' => 'StrongPass123!',
        ])->assertOk();
    }

    private function loginAdmin(): void
    {
        $headers = $this->statefulHeaders();
        $this->withHeaders($headers)->get('/sanctum/csrf-cookie')->assertStatus(204);
        $this->withHeaders($headers)->postJson('/api/v1/admin/auth/login', [
            'email' => $this->admin->email,
            'password' => 'AdminPass123!',
        ])->assertOk();
    }

    private function shippingPayload(): array
    {
        return [
            'label' => 'Home',
            'addressType' => 'home',
            'name' => 'Ananya Deshmukh',
            'phone' => '9876543210',
            'email' => 'ananya@example.com',
            'houseNumber' => '12B',
            'street' => 'MG Road',
            'area' => 'Camp',
            'city' => 'Pune',
            'state' => 'Maharashtra',
            'pinCode' => '411001',
        ];
    }

    private function createLocalOrder(string $paymentMethod = 'razorpay', ?string $couponCode = null, int $qty = 1): Order
    {
        $headers = $this->statefulHeaders();

        $this->withHeaders($headers)->postJson('/api/v1/cart/items', [
            'productId' => $this->product->id,
            'quantity' => $qty,
        ])->assertOk();

        $res = $this->withHeaders($headers)->postJson('/api/v1/orders', [
            'items' => [
                ['productId' => $this->product->id, 'quantity' => $qty],
            ],
            'shippingAddress' => $this->shippingPayload(),
            'paymentMethod' => $paymentMethod,
            'couponCode' => $couponCode,
        ])->assertStatus(201);

        return Order::findOrFail((int) $res->json('data.id'));
    }

    private function signPayment(string $rzpOrderId, string $rzpPaymentId): string
    {
        return hash_hmac('sha256', $rzpOrderId.'|'.$rzpPaymentId, $this->keySecret);
    }

    private function bindFakeGateway(array $fakeOrderResult, array $fakePaymentResult): void
    {
        $this->fakeGateway->fakeOrder = $fakeOrderResult;
        $this->fakeGateway->fakePayment = $fakePaymentResult;
    }

    public function test_razorpay_captured_payment_flow_calculates_server_total_and_verifies_idempotently(): void
    {
        $this->loginCustomer();
        $headers = $this->statefulHeaders();

        // Subtotal 29900 - 10% coupon (2990) + DTDC Regional Pune shipping 3000 = 29910 paise
        $order = $this->createLocalOrder('razorpay', 'YOG10', 1);
        $this->assertSame(29910, (int) $order->total_paise);

        $this->bindFakeGateway(
            ['id' => 'order_RzpSuccess01'],
            ['order_id' => 'order_RzpSuccess01', 'amount' => 29910, 'status' => 'captured', 'currency' => 'INR'],
        );

        $createRes = $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $order->id,
        ])->assertOk();

        $createRes->assertJsonPath('data.razorpayOrderId', 'order_RzpSuccess01')
            ->assertJsonPath('data.amountPaise', 29910)
            ->assertJsonPath('data.currency', 'INR')
            ->assertJsonPath('data.keyId', 'rzp_test_U7cPGJQp4KerQp')
            ->assertJsonPath('data.mode', 'test')
            ->assertJsonPath('data.prefill.name', 'Ananya Deshmukh')
            ->assertJsonPath('data.prefill.email', 'ananya@example.com')
            ->assertJsonPath('data.prefill.contact', '9876543210');

        // Ensure Key Secret is never exposed in response JSON
        $this->assertStringNotContainsString($this->keySecret, $createRes->getContent());

        $sig = $this->signPayment('order_RzpSuccess01', 'pay_RzpSuccess01');
        $verifyRes = $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_RzpSuccess01',
            'razorpay_payment_id' => 'pay_RzpSuccess01',
            'razorpay_signature' => $sig,
        ])->assertOk();

        $verifyRes->assertJsonPath('data.verified', true)
            ->assertJsonPath('data.order.paymentStatus', 'paid')
            ->assertJsonPath('data.order.paymentMode', 'test')
            ->assertJsonPath('data.order.razorpayOrderId', 'order_RzpSuccess01')
            ->assertJsonPath('data.order.razorpayPaymentId', 'pay_RzpSuccess01');

        $this->assertNotNull($verifyRes->json('data.order.paymentCapturedAt'));
        $this->assertSame(9, $this->product->fresh()->stock);

        // Idempotent repeat verify call with the same captured payment must succeed cleanly
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_RzpSuccess01',
            'razorpay_payment_id' => 'pay_RzpSuccess01',
            'razorpay_signature' => $sig,
        ])->assertOk()->assertJsonPath('data.verified', true);

        // Attempt to pay the already-paid order with a DIFFERENT payment ID must be rejected
        $sig2 = $this->signPayment('order_RzpSuccess01', 'pay_RzpDuplicateAttempt');
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_RzpSuccess01',
            'razorpay_payment_id' => 'pay_RzpDuplicateAttempt',
            'razorpay_signature' => $sig2,
        ])->assertStatus(422);
    }

    public function test_failed_payment_records_reason_and_allows_successful_retry(): void
    {
        $this->loginCustomer();
        $headers = $this->statefulHeaders();
        $order = $this->createLocalOrder('razorpay', null, 1);

        $this->bindFakeGateway(
            ['id' => 'order_RzpRetry01'],
            ['order_id' => 'order_RzpRetry01', 'amount' => (int) $order->total_paise, 'status' => 'captured', 'currency' => 'INR'],
        );

        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $order->id,
        ])->assertOk();

        // Simulate failed payment inside Razorpay modal
        $failRes = $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/failed', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_RzpRetry01',
            'razorpay_payment_id' => 'pay_Failed01',
            'reason' => 'Authentication failed at bank',
            'code' => 'BAD_REQUEST_ERROR',
        ])->assertOk();

        $failRes->assertJsonPath('data.order.paymentStatus', 'failed')
            ->assertJsonPath('data.order.paymentFailureReason', 'Authentication failed at bank');

        // Retry payment reuses unpaid razorpay_order_id cleanly
        $retryInit = $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $order->id,
        ])->assertOk();
        $retryInit->assertJsonPath('data.razorpayOrderId', 'order_RzpRetry01');

        $sig = $this->signPayment('order_RzpRetry01', 'pay_RetryOk02');
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_RzpRetry01',
            'razorpay_payment_id' => 'pay_RetryOk02',
            'razorpay_signature' => $sig,
        ])->assertOk()
            ->assertJsonPath('data.order.paymentStatus', 'paid')
            ->assertJsonPath('data.order.paymentFailureReason', null)
            ->assertJsonPath('data.order.razorpayPaymentId', 'pay_RetryOk02');
    }

    public function test_cancelled_checkout_keeps_order_pending_and_allows_later_retry(): void
    {
        $this->loginCustomer();
        $headers = $this->statefulHeaders();
        $order = $this->createLocalOrder('razorpay', null, 1);

        $this->bindFakeGateway(
            ['id' => 'order_RzpDismissed01'],
            ['order_id' => 'order_RzpDismissed01', 'amount' => (int) $order->total_paise, 'status' => 'captured', 'currency' => 'INR'],
        );

        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $order->id,
        ])->assertOk();

        // Modal dismissed without calling verify -> order remains pending, not paid
        $this->assertSame('pending', $order->fresh()->payment_status);

        $sig = $this->signPayment('order_RzpDismissed01', 'pay_AfterCancel01');
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_RzpDismissed01',
            'razorpay_payment_id' => 'pay_AfterCancel01',
            'razorpay_signature' => $sig,
        ])->assertOk()->assertJsonPath('data.order.paymentStatus', 'paid');
    }

    public function test_wrong_signature_and_mismatched_order_amount_currency_or_uncaptured_payment_are_rejected(): void
    {
        $this->loginCustomer();
        $headers = $this->statefulHeaders();
        $order = $this->createLocalOrder('razorpay', null, 1);

        // 1. Invalid signature
        $this->bindFakeGateway(
            ['id' => 'order_Sec01'],
            ['order_id' => 'order_Sec01', 'amount' => (int) $order->total_paise, 'status' => 'captured', 'currency' => 'INR'],
        );
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $order->id,
        ])->assertOk();

        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_Sec01',
            'razorpay_payment_id' => 'pay_Sec01',
            'razorpay_signature' => 'invalid_forged_signature',
        ])->assertStatus(422);
        $this->assertSame('pending', $order->fresh()->payment_status);

        // 2. Mismatched razorpay_order_id
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_OtherCustomer',
            'razorpay_payment_id' => 'pay_Sec01',
            'razorpay_signature' => $this->signPayment('order_OtherCustomer', 'pay_Sec01'),
        ])->assertStatus(422);

        // 3. Payment only authorized (not captured)
        $this->bindFakeGateway(
            ['id' => 'order_Sec01'],
            ['order_id' => 'order_Sec01', 'amount' => (int) $order->total_paise, 'status' => 'authorized', 'currency' => 'INR'],
        );
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_Sec01',
            'razorpay_payment_id' => 'pay_AuthOnly',
            'razorpay_signature' => $this->signPayment('order_Sec01', 'pay_AuthOnly'),
        ])->assertStatus(422);
        $this->assertSame('pending', $order->fresh()->payment_status);

        // 4. Amount mismatch
        $this->bindFakeGateway(
            ['id' => 'order_Sec01'],
            ['order_id' => 'order_Sec01', 'amount' => 100, 'status' => 'captured', 'currency' => 'INR'],
        );
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_Sec01',
            'razorpay_payment_id' => 'pay_LowAmt',
            'razorpay_signature' => $this->signPayment('order_Sec01', 'pay_LowAmt'),
        ])->assertStatus(422);
        $this->assertSame('pending', $order->fresh()->payment_status);

        // 5. Currency mismatch
        $this->bindFakeGateway(
            ['id' => 'order_Sec01'],
            ['order_id' => 'order_Sec01', 'amount' => (int) $order->total_paise, 'status' => 'captured', 'currency' => 'USD'],
        );
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $order->id,
            'razorpay_order_id' => 'order_Sec01',
            'razorpay_payment_id' => 'pay_Usd',
            'razorpay_signature' => $this->signPayment('order_Sec01', 'pay_Usd'),
        ])->assertStatus(422);
        $this->assertSame('pending', $order->fresh()->payment_status);
    }

    public function test_signed_webhooks_reconcile_deduplicate_and_reject_forged_signatures(): void
    {
        $this->loginCustomer();
        $headers = $this->statefulHeaders();
        $order = $this->createLocalOrder('razorpay', null, 1);

        $this->bindFakeGateway(['id' => 'order_Wh01'], []);
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $order->id,
        ])->assertOk();

        $captureBody = json_encode([
            'entity' => 'event',
            'event' => 'payment.captured',
            'payload' => [
                'payment' => [
                    'entity' => [
                        'id' => 'pay_WhCap01',
                        'order_id' => 'order_Wh01',
                        'amount' => (int) $order->total_paise,
                        'currency' => 'INR',
                        'status' => 'captured',
                        'method' => 'card',
                    ],
                ],
            ],
        ], JSON_THROW_ON_ERROR);

        // Invalid signature rejected with 401
        $this->call(
            'POST',
            '/api/v1/webhooks/razorpay',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_RAZORPAY_SIGNATURE' => 'forged_sig',
                'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_bad_1',
            ],
            $captureBody,
        )->assertStatus(401);

        $validSig = hash_hmac('sha256', $captureBody, $this->webhookSecret);

        // Valid signed webhook reconciles order to paid
        $this->call(
            'POST',
            '/api/v1/webhooks/razorpay',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_RAZORPAY_SIGNATURE' => $validSig,
                'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_cap_01',
            ],
            $captureBody,
        )->assertOk()->assertJsonPath('duplicate', false)->assertJsonPath('status', 'processed');

        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertSame('pay_WhCap01', $order->fresh()->razorpay_payment_id);

        // Duplicate webhook delivery must be cleanly ignored (idempotent)
        $this->call(
            'POST',
            '/api/v1/webhooks/razorpay',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_RAZORPAY_SIGNATURE' => $validSig,
                'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_cap_01',
            ],
            $captureBody,
        )->assertOk()->assertJsonPath('duplicate', true);

        $this->assertSame(1, RazorpayWebhookEvent::where('event_id', 'evt_cap_01')->count());

        // Late payment.failed webhook must never downgrade an already-paid order
        $lateFailBody = json_encode([
            'entity' => 'event',
            'event' => 'payment.failed',
            'payload' => [
                'payment' => [
                    'entity' => [
                        'id' => 'pay_WhLateFail',
                        'order_id' => 'order_Wh01',
                        'amount' => (int) $order->total_paise,
                        'currency' => 'INR',
                        'error_description' => 'Timeout from bank',
                    ],
                ],
            ],
        ], JSON_THROW_ON_ERROR);
        $lateFailSig = hash_hmac('sha256', $lateFailBody, $this->webhookSecret);

        $this->call(
            'POST',
            '/api/v1/webhooks/razorpay',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_RAZORPAY_SIGNATURE' => $lateFailSig,
                'HTTP_X_RAZORPAY_EVENT_ID' => 'evt_late_fail_01',
            ],
            $lateFailBody,
        )->assertOk()->assertJsonPath('status', 'ignored');

        $this->assertSame('paid', $order->fresh()->payment_status);
    }

    public function test_cod_checkout_remains_functional_and_admin_sees_razorpay_details(): void
    {
        $this->loginCustomer();
        $headers = $this->statefulHeaders();

        // COD checkout applies COD fee (2500 paise) + DTDC Regional Pune shipping (3000) on 29900 = 35400
        $codOrder = $this->createLocalOrder('cod', null, 1);
        $this->assertSame('cod', $codOrder->payment_method);
        $this->assertSame('pending', $codOrder->payment_status);
        $this->assertSame(35400, (int) $codOrder->total_paise);

        // COD orders must be blocked from Razorpay order creation
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $codOrder->id,
        ])->assertStatus(422);

        // Also create and verify a Razorpay order to inspect in Admin view
        $rzpLocalOrder = $this->createLocalOrder('razorpay', null, 1);
        $this->bindFakeGateway(
            ['id' => 'order_AdminView01'],
            ['order_id' => 'order_AdminView01', 'amount' => (int) $rzpLocalOrder->total_paise, 'status' => 'captured', 'currency' => 'INR'],
        );
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/create-order', [
            'orderId' => $rzpLocalOrder->id,
        ])->assertOk();

        $sig = $this->signPayment('order_AdminView01', 'pay_AdminView01');
        $this->withHeaders($headers)->postJson('/api/v1/payments/razorpay/verify', [
            'orderId' => $rzpLocalOrder->id,
            'razorpay_order_id' => 'order_AdminView01',
            'razorpay_payment_id' => 'pay_AdminView01',
            'razorpay_signature' => $sig,
        ])->assertOk();

        // Admin inspects order details & customer address snapshot
        $this->loginAdmin();
        $adminRes = $this->withHeaders($headers)->getJson("/api/v1/admin/orders/{$rzpLocalOrder->id}")
            ->assertOk();

        $adminRes->assertJsonPath('data.paymentMethod', 'razorpay')
            ->assertJsonPath('data.paymentStatus', 'paid')
            ->assertJsonPath('data.paymentMode', 'test')
            ->assertJsonPath('data.razorpayOrderId', 'order_AdminView01')
            ->assertJsonPath('data.razorpayPaymentId', 'pay_AdminView01')
            ->assertJsonPath('data.shippingAddress.name', 'Ananya Deshmukh')
            ->assertJsonPath('data.shippingAddress.pinCode', '411001');
    }
}
