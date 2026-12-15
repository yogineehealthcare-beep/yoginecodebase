<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class OptionalVariantNameTest extends TestCase
{
    use RefreshDatabase;

    private function statefulHeaders(): array
    {
        return ['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'];
    }

    private function createAdmin(): AdminUser
    {
        return AdminUser::create([
            'name' => 'Catalog Admin',
            'email' => 'variantadmin@yogineehealthcare.com',
            'password' => Hash::make('Password123!'),
            'role' => 'admin',
        ])->refresh();
    }

    private function createCategory(): Category
    {
        return Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'description' => 'Ayurvedic formulations',
            'image' => '',
            'sort_order' => 1,
            'is_active' => true,
        ]);
    }

    public function test_product_create_update_cart_and_checkout_with_empty_variant_size(): void
    {
        $admin = $this->createAdmin();
        $category = $this->createCategory();
        $customer = Customer::create([
            'name' => 'Unsized Tester',
            'email' => 'unsized@yogineehealthcare.com',
            'phone' => '9876543210',
            'password' => Hash::make('Customer123!'),
        ]);

        // 1. Create product with variant having null name (no auto-generated label)
        $createRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/products', [
                'name' => 'Unsized Ayurvedic Blend',
                'slug' => 'unsized-ayurvedic-blend',
                'sku' => 'YH-UNSIZED-01',
                'categoryId' => $category->id,
                'shortDescription' => 'Pure herbal formulation',
                'description' => 'Detailed description for pure herbal formulation.',
                'ingredients' => 'Bhringaraja, Thila Taila',
                'usage' => 'Apply gently.',
                'safetyInfo' => 'External use only.',
                'mrpPaise' => 35000,
                'pricePaise' => 29900,
                'stock' => 20,
                'images' => ['/assets/products/yoginee-bhringa-hair-oil-live.jpg'],
                'status' => 'published',
                'variants' => [
                    [
                        'name' => null,
                        'sku' => 'YH-UNSIZED-V1',
                        'mrpPaise' => 35000,
                        'pricePaise' => 29900,
                        'stock' => 20,
                        'isDefault' => true,
                    ],
                ],
            ]);

        $createRes->assertStatus(201);
        $productId = $createRes->json('data.id');
        $this->assertNull($createRes->json('data.variants.0.name'));

        $dbVariant = ProductVariant::where('product_id', $productId)->firstOrFail();
        $this->assertNull($dbVariant->name);

        // 2. Update product passing empty/whitespace variant name -> stays NULL, preserves price/SKU/stock
        $updateRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/products/{$productId}", [
                'variants' => [
                    [
                        'name' => '   ',
                        'sku' => 'YH-UNSIZED-V1-UPDATED',
                        'mrpPaise' => 36000,
                        'pricePaise' => 28000,
                        'stock' => 15,
                        'isDefault' => true,
                    ],
                ],
            ]);

        $updateRes->assertStatus(200);
        $this->assertNull($updateRes->json('data.variants.0.name'));
        $updatedVariantId = $updateRes->json('data.variants.0.id');
        $this->assertSame('YH-UNSIZED-V1-UPDATED', $updateRes->json('data.variants.0.sku'));
        $this->assertSame(28000, $updateRes->json('data.variants.0.pricePaise'));

        // 3. Switch cleanly to customer session and add unsized variant to cart & complete COD checkout
        $this->app['auth']->forgetGuards();
        $buyer = $customer->fresh();
        $cartRes = $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/cart/items', [
                'productId' => $productId,
                'variantId' => $updatedVariantId,
                'quantity' => 2,
            ]);
        $cartRes->assertStatus(200);
        $this->assertSame(56000, $cartRes->json('data.subtotalPaise'));

        $orderRes = $this->actingAs($buyer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/orders', [
                'paymentMethod' => 'cod',
                'items' => [
                    [
                        'productId' => $productId,
                        'variantId' => $updatedVariantId,
                        'quantity' => 2,
                    ],
                ],
                'shippingAddress' => [
                    'name' => 'Unsized Tester',
                    'phone' => '9876543210',
                    'houseNumber' => 'Plot 10',
                    'street' => 'Nippani Industrial Estate',
                    'area' => 'MIDC',
                    'city' => 'Nippani',
                    'state' => 'Karnataka',
                    'pinCode' => '591237',
                ],
            ]);

        $orderRes->assertStatus(201);
        $this->assertSame(56000, $orderRes->json('data.subtotalPaise'));
        $this->assertNull($orderRes->json('data.items.0.variantName'));
        $this->assertSame(13, ProductVariant::findOrFail($updatedVariantId)->stock);
    }

    public function test_product_with_named_variant_size_continues_working(): void
    {
        $admin = $this->createAdmin();
        $category = $this->createCategory();
        $customer = Customer::create([
            'name' => 'Sized Tester',
            'email' => 'sized@yogineehealthcare.com',
            'phone' => '9876543210',
            'password' => Hash::make('Customer123!'),
        ]);

        $createRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/products', [
                'name' => 'Yoginee Sized Oil',
                'slug' => 'yoginee-sized-oil',
                'sku' => 'YH-SIZED-01',
                'categoryId' => $category->id,
                'shortDescription' => 'Classic Bhringa Oil',
                'description' => 'Detailed description for sized Bhringa Oil.',
                'mrpPaise' => 45000,
                'pricePaise' => 39900,
                'stock' => 30,
                'images' => ['/assets/products/yoginee-bhringa-hair-oil-live.jpg'],
                'status' => 'published',
                'variants' => [
                    [
                        'name' => '200 ml',
                        'sku' => 'YH-SIZED-200',
                        'mrpPaise' => 45000,
                        'pricePaise' => 39900,
                        'stock' => 30,
                        'isDefault' => true,
                    ],
                ],
            ]);

        $createRes->assertStatus(201);
        $productId = $createRes->json('data.id');
        $variantId = $createRes->json('data.variants.0.id');
        $this->assertSame('200 ml', $createRes->json('data.variants.0.name'));

        $this->app['auth']->forgetGuards();
        $orderRes = $this->actingAs($customer->fresh(), 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/orders', [
                'paymentMethod' => 'cod',
                'items' => [
                    [
                        'productId' => $productId,
                        'variantId' => $variantId,
                        'quantity' => 1,
                    ],
                ],
                'shippingAddress' => [
                    'name' => 'Sized Tester',
                    'phone' => '9876543210',
                    'houseNumber' => 'Plot 10',
                    'street' => 'Nippani Industrial Estate',
                    'area' => 'MIDC',
                    'city' => 'Nippani',
                    'state' => 'Karnataka',
                    'pinCode' => '591237',
                ],
            ]);

        $orderRes->assertStatus(201);
        $this->assertSame('200 ml', $orderRes->json('data.items.0.variantName'));
        $this->assertSame(39900, $orderRes->json('data.subtotalPaise'));
        $this->assertSame(29, ProductVariant::findOrFail($variantId)->stock);
    }
}
