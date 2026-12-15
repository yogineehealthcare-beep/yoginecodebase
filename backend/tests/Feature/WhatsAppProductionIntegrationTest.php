<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppWebhookEvent;
use App\Services\ShippingService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WhatsAppProductionIntegrationTest extends TestCase
{
    use RefreshDatabase;

    private string $appSecret = 'test_meta_app_secret_001';

    private string $verifyToken = 'test_meta_verify_token_001';

    private Category $category;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        ShippingService::ensureDefaultsSeeded();

        $this->category = Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        $this->product = Product::create([
            'category_id' => $this->category->id,
            'name' => 'Yoginee Bhringa Hair Oil (100 ml)',
            'slug' => 'yoginee-bhringa-hair-oil-100ml',
            'sku' => 'YH-BHRINGA-WA',
            'description' => 'Hair oil',
            'short_description' => 'Hair oil',
            'ingredients' => 'Bhringa',
            'usage' => 'Apply',
            'safety_info' => 'External',
            'mrp_paise' => 29900,
            'price_paise' => 24900,
            'stock' => 50,
            'weight_grams' => 150,
            'low_stock_threshold' => 5,
            'images' => ['/storage/uploads/test.jpg'],
            'status' => 'published',
        ]);

        config([
            'services.whatsapp.enabled' => true,
            'services.whatsapp.access_token' => 'test_system_user_token_xyz',
            'services.whatsapp.phone_number_id' => '1535068993017915',
            'services.whatsapp.business_account_id' => '99887766554433',
            'services.whatsapp.verify_token' => $this->verifyToken,
            'services.whatsapp.app_secret' => $this->appSecret,
            'services.whatsapp.admin_phone' => '919876500001',
            'services.whatsapp.api_version' => 'v21.0',
            'services.whatsapp.template_language' => 'en',
            'services.whatsapp.welcome_template' => 'customer_welcome_v1',
            'services.whatsapp.customer_order_template' => 'order_confirmation_v1',
        ]);
    }

    private function sign(string $rawBody): string
    {
        return 'sha256='.hash_hmac('sha256', $rawBody, $this->appSecret);
    }

    private function postSigned(string $rawBody)
    {
        return $this->call(
            'POST',
            '/api/v1/webhooks/whatsapp',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => $this->sign($rawBody),
            ],
            $rawBody,
        );
    }

    public function test_welcome_template_cod_confirmation_and_delivery_status_lifecycle(): void
    {
        Http::fake([
            'https://graph.facebook.com/*' => Http::sequence()
                ->push(['messages' => [['id' => 'wamid.welcome.1']]], 200)
                ->push(['messages' => [['id' => 'wamid.admin.cod.1']]], 200)
                ->push(['messages' => [['id' => 'wamid.cust.order.1']]], 200),
        ]);

        // 1. Customer registration dispatches approved welcome template
        $reg = $this->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'])
            ->postJson('/api/v1/auth/register', [
                'name' => 'Aarav Kulkarni',
                'email' => 'aarav@example.test',
                'phone' => '9876543210',
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
            ]);
        $reg->assertCreated();

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'direction' => 'outbound',
            'recipient_role' => 'customer',
            'template_or_action' => 'customer_welcome',
            'provider_message_id' => 'wamid.welcome.1',
            'status' => 'sent',
        ]);

        // 2. COD order with whatsappOptIn sends admin alert + single idempotent customer order confirmation template
        $customer = Customer::where('email', 'aarav@example.test')->firstOrFail();
        $orderRes = $this->actingAs($customer, 'web')
            ->withHeaders(['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'])
            ->postJson('/api/v1/orders', [
                'items' => [['productId' => (string) $this->product->id, 'quantity' => 1]],
                'shippingAddress' => [
                    'name' => 'Aarav Kulkarni',
                    'phone' => '9876543210',
                    'houseNumber' => '12',
                    'street' => 'Laxmipuri',
                    'area' => 'Near Bindu Chowk',
                    'city' => 'Kolhapur',
                    'state' => 'Maharashtra',
                    'pinCode' => '416001',
                ],
                'paymentMethod' => 'cod',
                'checkoutSource' => 'buy_now',
                'whatsappOptIn' => true,
            ]);
        $orderRes->assertCreated();
        $orderId = (int) $orderRes->json('data.id');

        $this->assertDatabaseHas('whatsapp_message_logs', [
            'order_id' => $orderId,
            'recipient_role' => 'admin',
            'template_or_action' => 'new_order_alert',
            'provider_message_id' => 'wamid.admin.cod.1',
            'status' => 'sent',
        ]);
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'order_id' => $orderId,
            'recipient_role' => 'customer',
            'message_type' => 'template',
            'template_or_action' => 'customer_order_confirmed',
            'provider_message_id' => 'wamid.cust.order.1',
            'status' => 'sent',
        ]);

        // 3. Delivery status webhook updates: sent -> delivered -> read, never downgraded
        foreach (['delivered', 'read', 'sent'] as $statusName) {
            $statusPayload = json_encode([
                'object' => 'whatsapp_business_account',
                'entry' => [[
                    'changes' => [[
                        'field' => 'messages',
                        'value' => [
                            'statuses' => [[
                                'id' => 'wamid.cust.order.1',
                                'status' => $statusName,
                                'timestamp' => '1796976000',
                                'recipient_id' => '919876543210',
                            ]],
                        ],
                    ]],
                ]],
            ], JSON_THROW_ON_ERROR);

            $this->postSigned($statusPayload)->assertOk()->assertJsonPath('statuses', 1);
        }

        // Log stays 'read' because stale 'sent' must not downgrade 'read'
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'provider_message_id' => 'wamid.cust.order.1',
            'status' => 'read',
        ]);

        // Duplicate delivery status webhook is safely deduplicated
        $dupReadPayload = json_encode([
            'object' => 'whatsapp_business_account',
            'entry' => [[
                'changes' => [[
                    'field' => 'messages',
                    'value' => [
                        'statuses' => [[
                            'id' => 'wamid.cust.order.1',
                            'status' => 'read',
                            'timestamp' => '1796976000',
                            'recipient_id' => '919876543210',
                        ]],
                    ],
                ]],
            ]],
        ], JSON_THROW_ON_ERROR);
        $this->postSigned($dupReadPayload)->assertOk()->assertJsonPath('duplicates', 1);

        // 4. Failed status webhook captures Meta error safely without throwing
        $failPayload = json_encode([
            'object' => 'whatsapp_business_account',
            'entry' => [[
                'changes' => [[
                    'field' => 'messages',
                    'value' => [
                        'statuses' => [[
                            'id' => 'wamid.welcome.1',
                            'status' => 'failed',
                            'recipient_id' => '919876543210',
                            'errors' => [[
                                'code' => 131026,
                                'title' => 'Message undeliverable',
                                'message' => 'Recipient number not on WhatsApp',
                            ]],
                        ]],
                    ],
                ]],
            ]],
        ], JSON_THROW_ON_ERROR);
        $this->postSigned($failPayload)->assertOk()->assertJsonPath('statuses', 1);
        $this->assertDatabaseHas('whatsapp_message_logs', [
            'provider_message_id' => 'wamid.welcome.1',
            'status' => 'failed',
            'error_message' => 'Message undeliverable: Recipient number not on WhatsApp',
        ]);

        // 5. Generic incoming customer text message recorded cleanly as ignored (never mutates orders)
        $textMsgPayload = json_encode([
            'object' => 'whatsapp_business_account',
            'entry' => [[
                'changes' => [[
                    'field' => 'messages',
                    'value' => [
                        'messages' => [[
                            'from' => '919876543210',
                            'id' => 'wamid.in.text.1',
                            'type' => 'text',
                            'text' => ['body' => 'Hello'],
                        ]],
                    ],
                ]],
            ]],
        ], JSON_THROW_ON_ERROR);
        $this->postSigned($textMsgPayload)->assertOk()->assertJsonPath('processed', 1);
        $this->assertDatabaseHas('whatsapp_webhook_events', [
            'message_id' => 'wamid.in.text.1',
            'processing_status' => 'ignored',
        ]);

        Http::assertSentCount(3);
    }
}
