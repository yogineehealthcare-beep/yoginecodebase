<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Banner;
use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Review;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class HomepageAndReviewsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(\Database\Seeders\CatalogSeeder::class);
    }

    private function statefulHeaders(): array
    {
        return [
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ];
    }

    public function test_public_banners_endpoint_supports_placement_filter(): void
    {
        // 1. Fetch Banner 1 (Hero Carousel)
        $resHero = $this->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/banners?placement=banner_1');

        $resHero->assertStatus(200);
        $heroBanners = $resHero->json('data');
        $this->assertNotEmpty($heroBanners);
        foreach ($heroBanners as $b) {
            $this->assertEquals('banner_1', $b['placement']);
        }

        // 2. Fetch Banner 2 (Mid-Page Promo)
        $resPromo = $this->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/banners?placement=banner_2');

        $resPromo->assertStatus(200);
        $promoBanners = $resPromo->json('data');
        $this->assertNotEmpty($promoBanners);
        foreach ($promoBanners as $b) {
            $this->assertEquals('banner_2', $b['placement']);
        }
    }

    public function test_customer_storefront_never_exposes_demo_placeholder_products(): void
    {
        // Insert a dummy demo placeholder product to test filter resilience
        Product::create([
            'category_id' => 1,
            'name' => '[Demo Placeholder] Temporary Scalp Tonic',
            'slug' => 'demo-placeholder-tonic',
            'sku' => 'DEMO-TONIC-01',
            'description' => 'Placeholder item for catalog testing',
            'mrp_paise' => 39900,
            'price_paise' => 34900,
            'stock' => 20,
            'images' => [],
            'status' => 'published',
        ]);

        $response = $this->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/products');

        $response->assertStatus(200);
        $products = $response->json('data');

        $this->assertNotEmpty($products);
        foreach ($products as $p) {
            $this->assertStringNotContainsString('[Demo Placeholder]', $p['name']);
        }
    }

    public function test_brand_content_endpoint_returns_verified_ayurvedic_details(): void
    {
        $response = $this->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/content/brand');

        $response->assertStatus(200);
        $brand = $response->json('data');

        $this->assertNotEmpty($brand['pharmacyInfo']['name']);
        $this->assertStringContainsString('Shri Shailam Ayurvedic Pharmacy', $brand['pharmacyInfo']['name']);
        $this->assertNotEmpty($brand['ingredients']);
        $this->assertEquals('Bhringraj', $brand['ingredients'][0]['name']);
    }

    public function test_guest_cannot_submit_review_and_must_authenticate(): void
    {
        $product = Product::where('status', 'published')->firstOrFail();

        $response = $this->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/reviews', [
                'productId' => $product->id,
                'displayName' => 'Anonymous Guest',
                'rating' => 5,
                'title' => 'Trying to post anonymously',
                'body' => 'Guests should be blocked from posting reviews.',
            ]);

        $response->assertStatus(401);

        $eligibility = $this->withHeaders($this->statefulHeaders())
            ->getJson("/api/v1/reviews/eligibility?productId={$product->id}");
        $eligibility->assertStatus(200)
            ->assertJsonPath('data.authenticated', false)
            ->assertJsonPath('data.eligible', false)
            ->assertJsonPath('data.reason', 'login_required');
    }

    public function test_authenticated_customer_without_delivered_order_cannot_submit_review(): void
    {
        $product = Product::where('status', 'published')->firstOrFail();
        $otherProduct = Product::create([
            'category_id' => $product->category_id,
            'name' => 'Another Ayurvedic Product',
            'slug' => 'another-ayurvedic-product',
            'sku' => 'YH-OTHER-01',
            'description' => 'Another authentic herbal oil',
            'mrp_paise' => 30000,
            'price_paise' => 25000,
            'stock' => 15,
            'images' => [],
            'status' => 'published',
        ]);

        $buyer = Customer::create([
            'name' => 'Priya Sharma',
            'email' => 'priya@yoginee.test',
            'phone' => '9876543211',
            'password' => Hash::make('Password123!'),
        ])->refresh();

        $otherBuyer = Customer::create([
            'name' => 'Rohan Verma',
            'email' => 'rohan@yoginee.test',
            'phone' => '9876543212',
            'password' => Hash::make('Password123!'),
        ])->refresh();

        // 1. Item only in cart does not qualify
        $cart = Cart::create(['customer_id' => $buyer->id]);
        CartItem::create([
            'cart_id' => $cart->id,
            'product_id' => $product->id,
            'quantity' => 1,
            'unit_price_paise' => $product->price_paise,
        ]);

        $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/reviews', [
                'productId' => $product->id,
                'displayName' => 'Priya Sharma',
                'rating' => 5,
                'title' => 'Only added to cart',
                'body' => 'Should never be accepted as a verified purchase review.',
            ])
            ->assertStatus(403);

        // 2. Pending / cancelled / failed orders do not qualify
        foreach (['pending', 'cancelled'] as $status) {
            $order = Order::create([
                'order_number' => 'ORD-' . strtoupper($status),
                'customer_id' => $buyer->id,
                'subtotal_paise' => $product->price_paise,
                'shipping_paise' => 0,
                'cod_charge_paise' => 0,
                'coupon_discount_paise' => 0,
                'total_paise' => $product->price_paise,
                'payment_method' => 'cod',
                'payment_status' => 'pending',
                'fulfillment_status' => $status,
                'status_history' => [],
                'shipping_address' => ['city' => 'Belagavi'],
            ]);
            OrderItem::create([
                'order_id' => $order->id,
                'product_id' => $product->id,
                'product_name' => $product->name,
                'quantity' => 1,
                'price_paise' => $product->price_paise,
                'mrp_paise' => $product->mrp_paise,
            ]);
        }

        // Delivered order but failed payment does not qualify
        $failedPayOrder = Order::create([
            'order_number' => 'ORD-FAILED-PAY',
            'customer_id' => $buyer->id,
            'subtotal_paise' => $product->price_paise,
            'shipping_paise' => 0,
            'cod_charge_paise' => 0,
            'coupon_discount_paise' => 0,
            'total_paise' => $product->price_paise,
            'payment_method' => 'razorpay',
            'payment_status' => 'failed',
            'fulfillment_status' => 'delivered',
            'status_history' => [],
            'shipping_address' => ['city' => 'Belagavi'],
        ]);
        OrderItem::create([
            'order_id' => $failedPayOrder->id,
            'product_id' => $product->id,
            'product_name' => $product->name,
            'quantity' => 1,
            'price_paise' => $product->price_paise,
            'mrp_paise' => $product->mrp_paise,
        ]);

        // Another customer's delivered order for the same product cannot be spoofed
        $othersDeliveredOrder = Order::create([
            'order_number' => 'ORD-OTHER-DELIVERED',
            'customer_id' => $otherBuyer->id,
            'subtotal_paise' => $product->price_paise,
            'shipping_paise' => 0,
            'cod_charge_paise' => 0,
            'coupon_discount_paise' => 0,
            'total_paise' => $product->price_paise,
            'payment_method' => 'cod',
            'payment_status' => 'paid',
            'fulfillment_status' => 'delivered',
            'status_history' => [],
            'shipping_address' => ['city' => 'Pune'],
        ]);
        OrderItem::create([
            'order_id' => $othersDeliveredOrder->id,
            'product_id' => $product->id,
            'product_name' => $product->name,
            'quantity' => 1,
            'price_paise' => $product->price_paise,
            'mrp_paise' => $product->mrp_paise,
        ]);

        // Buyer has delivered order ONLY for $otherProduct, not $product
        $otherProductDelivered = Order::create([
            'order_number' => 'ORD-DIFF-PRODUCT',
            'customer_id' => $buyer->id,
            'subtotal_paise' => $otherProduct->price_paise,
            'shipping_paise' => 0,
            'cod_charge_paise' => 0,
            'coupon_discount_paise' => 0,
            'total_paise' => $otherProduct->price_paise,
            'payment_method' => 'cod',
            'payment_status' => 'paid',
            'fulfillment_status' => 'delivered',
            'status_history' => [],
            'shipping_address' => ['city' => 'Belagavi'],
        ]);
        OrderItem::create([
            'order_id' => $otherProductDelivered->id,
            'product_id' => $otherProduct->id,
            'product_name' => $otherProduct->name,
            'quantity' => 1,
            'price_paise' => $otherProduct->price_paise,
            'mrp_paise' => $otherProduct->mrp_paise,
        ]);

        $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/reviews', [
                'productId' => $product->id,
                'customerId' => $otherBuyer->id,
                'orderId' => $othersDeliveredOrder->id,
                'isVerifiedPurchase' => true,
                'status' => 'approved',
                'displayName' => 'Priya Sharma',
                'rating' => 5,
                'title' => 'Trying to spoof another order',
                'body' => 'Should be blocked because this customer did not receive a delivered order for this product.',
            ])
            ->assertStatus(403)
            ->assertJsonPath('message', 'Verified purchase required: Only customers who have received a delivered order containing this product can submit a review.');
    }

    public function test_verified_delivered_customer_review_profanity_duplicate_and_admin_moderation(): void
    {
        $product = Product::where('status', 'published')->firstOrFail();
        $buyer = Customer::create([
            'name' => 'Sunil Joshi',
            'email' => 'sunil@yoginee.test',
            'phone' => '9876543219',
            'password' => Hash::make('Password123!'),
        ])->refresh();

        $deliveredOrder = Order::create([
            'order_number' => 'ORD-DELIVERED-1',
            'customer_id' => $buyer->id,
            'subtotal_paise' => $product->price_paise,
            'shipping_paise' => 0,
            'cod_charge_paise' => 0,
            'coupon_discount_paise' => 0,
            'total_paise' => $product->price_paise,
            'payment_method' => 'cod',
            'payment_status' => 'paid',
            'fulfillment_status' => 'delivered',
            'status_history' => [],
            'shipping_address' => ['city' => 'Nippani'],
        ]);
        OrderItem::create([
            'order_id' => $deliveredOrder->id,
            'product_id' => $product->id,
            'product_name' => $product->name,
            'quantity' => 1,
            'price_paise' => $product->price_paise,
            'mrp_paise' => $product->mrp_paise,
        ]);

        // 1. Profanity review from eligible customer is rejected
        $profaneRes = $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/reviews', [
                'productId' => $product->id,
                'displayName' => 'Sunil Joshi',
                'rating' => 1,
                'title' => 'This is total bullshit',
                'body' => 'Very unhappy with this, it feels like complete bullshit.',
            ]);
        $profaneRes->assertStatus(422)
            ->assertJsonStructure(['message', 'errors']);

        // 2. Clean review from eligible customer succeeds cleanly, linked server-side to delivered order
        $submitRes = $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/reviews', [
                'productId' => $product->id,
                'status' => 'approved', // Must be ignored on server; starts pending!
                'displayName' => 'Sunil Joshi',
                'rating' => 5,
                'title' => 'Excellent soothing scalp oil',
                'body' => 'The oil feels remarkably pure and cools down the scalp pleasantly.',
            ]);

        $submitRes->assertStatus(201)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.isVerifiedPurchase', true)
            ->assertJsonPath('data.orderId', (string) $deliveredOrder->id);
        $reviewId = $submitRes->json('data.id');

        // Duplicate review for the same product + delivered order is rejected
        $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/reviews', [
                'productId' => $product->id,
                'displayName' => 'Sunil Joshi',
                'rating' => 5,
                'title' => 'Second duplicate attempt',
                'body' => 'Should be rejected because this delivered order was already reviewed.',
            ])
            ->assertStatus(422);

        // Review is pending and NOT yet visible on public storefront
        $publicRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/reviews');
        $publicIds = collect($publicRes->json('data'))->pluck('id')->all();
        $this->assertNotContains((string) $reviewId, $publicIds);

        // 3. Admin logs in and approves review
        AdminUser::create([
            'name' => 'Store Moderator',
            'email' => 'mod@yogineehealthcare.com',
            'password' => Hash::make('SecretPass123!'),
            'role' => 'admin',
        ]);

        $this->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/auth/login', [
                'email' => 'mod@yogineehealthcare.com',
                'password' => 'SecretPass123!',
            ])
            ->assertStatus(200);

        $approveRes = $this->actingAs(AdminUser::where('email', 'mod@yogineehealthcare.com')->firstOrFail(), 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/reviews/{$reviewId}/status", [
                'status' => 'approved',
                'adminNotes' => 'Verified customer feedback',
            ]);
        $approveRes->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        // 4. Now visible publicly with Verified Purchase badge
        $publicAfter = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/reviews');
        $found = collect($publicAfter->json('data'))->firstWhere('id', (string) $reviewId);
        $this->assertNotNull($found);
        $this->assertTrue($found['isVerifiedPurchase']);
        $this->assertTrue($found['isVerifiedBuyer']);
    }
}
