<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Product;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\OwnerAddressBookSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CustomerAddressBookTest extends TestCase
{
    use RefreshDatabase;

    private function statefulHeaders(): array
    {
        return ['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'];
    }

    public function test_customer_address_book_crud_default_isolation_and_order_snapshot_immutability(): void
    {
        $this->seed(CatalogSeeder::class);
        $product = Product::where('status', 'published')->firstOrFail();

        $alice = Customer::create([
            'name' => 'Alice Deshmukh',
            'email' => 'alice@yoginee.test',
            'phone' => '9876543210',
            'password' => Hash::make('Password123!'),
        ])->refresh();

        $bob = Customer::create([
            'name' => 'Bob Kulkarni',
            'email' => 'bob@yoginee.test',
            'phone' => '9876543211',
            'password' => Hash::make('Password123!'),
        ])->refresh();

        $this->withHeaders($this->statefulHeaders())->get('/sanctum/csrf-cookie')->assertStatus(204);
        $this->withHeaders($this->statefulHeaders())->postJson('/api/v1/auth/login', [
            'email' => 'alice@yoginee.test',
            'password' => 'Password123!',
        ])->assertOk();

        // 1. Add multiple addresses for Alice (Home default, Office secondary)
        $homeRes = $this->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/auth/addresses', [
                'label' => 'Home',
                'addressType' => 'home',
                'name' => 'Alice Deshmukh',
                'phone' => '9876543210',
                'houseNumber' => '101',
                'street' => 'Laxmi Road',
                'area' => 'Sadashiv Peth',
                'landmark' => 'Near Alka Talkies',
                'city' => 'Pune',
                'state' => 'Maharashtra',
                'pinCode' => '411030',
                'isDefault' => true,
            ])->assertStatus(201);
        $homeId = $homeRes->json('data.id');

        $officeRes = $this->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/auth/addresses', [
                'label' => 'Work',
                'addressType' => 'office',
                'name' => 'Alice Deshmukh',
                'phone' => '9876543210',
                'houseNumber' => '404',
                'street' => 'FC Road',
                'area' => 'Deccan',
                'city' => 'Pune',
                'state' => 'Maharashtra',
                'pinCode' => '411004',
                'isDefault' => false,
            ])->assertStatus(201);
        $workId = $officeRes->json('data.id');

        // 2. Customer isolation: Bob cannot edit, set default, or delete Alice's addresses
        $this->withHeaders($this->statefulHeaders())->postJson('/api/v1/auth/logout')->assertOk();
        $this->withHeaders($this->statefulHeaders())->postJson('/api/v1/auth/login', [
            'email' => 'bob@yoginee.test',
            'password' => 'Password123!',
        ])->assertOk();

        $this->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/auth/addresses/{$homeId}", ['city' => 'Hacked'])
            ->assertStatus(404);
        $this->withHeaders($this->statefulHeaders())
            ->postJson("/api/v1/auth/addresses/{$homeId}/default")
            ->assertStatus(404);
        $this->withHeaders($this->statefulHeaders())
            ->deleteJson("/api/v1/auth/addresses/{$homeId}")
            ->assertStatus(404);

        // Log back in as Alice
        $this->withHeaders($this->statefulHeaders())->postJson('/api/v1/auth/logout')->assertOk();
        $this->withHeaders($this->statefulHeaders())->postJson('/api/v1/auth/login', [
            'email' => 'alice@yoginee.test',
            'password' => 'Password123!',
        ])->assertOk();

        // 3. Alice places an order with Home address
        $orderRes = $this->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/orders', [
                'items' => [['productId' => $product->id, 'quantity' => 1]],
                'shippingAddress' => [
                    'label' => 'Home',
                    'addressType' => 'home',
                    'name' => 'Alice Deshmukh',
                    'phone' => '9876543210',
                    'houseNumber' => '101',
                    'street' => 'Laxmi Road',
                    'area' => 'Sadashiv Peth',
                    'landmark' => 'Near Alka Talkies',
                    'city' => 'Pune',
                    'state' => 'Maharashtra',
                    'pinCode' => '411030',
                ],
                'paymentMethod' => 'cod',
            ])->assertStatus(201);
        $orderId = $orderRes->json('data.id');

        // 4. Alice edits Home address & sets Work as default -> old order snapshot remains unchanged
        $this->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/auth/addresses/{$homeId}", [
                'houseNumber' => '999',
                'street' => 'Edited Boulevard',
                'pinCode' => '411001',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.houseNumber', '999');

        $this->withHeaders($this->statefulHeaders())
            ->postJson("/api/v1/auth/addresses/{$workId}/default")
            ->assertStatus(200)
            ->assertJsonPath('data.isDefault', true);

        $orderReload = $this->withHeaders($this->statefulHeaders())
            ->getJson("/api/v1/orders/{$orderId}")
            ->assertStatus(200);
        $this->assertSame('101', $orderReload->json('data.shippingAddress.houseNumber'));
        $this->assertSame('Laxmi Road', $orderReload->json('data.shippingAddress.street'));

        // 5. Alice deletes default Work address -> Home becomes default cleanly
        $this->withHeaders($this->statefulHeaders())
            ->deleteJson("/api/v1/auth/addresses/{$workId}")
            ->assertStatus(200);
        $meRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/auth/me')->assertStatus(200);
        $this->assertCount(1, $meRes->json('data.addresses'));
        $this->assertTrue($meRes->json('data.addresses.0.isDefault'));
    }

    public function test_owner_address_book_seeder_preserves_shri_shailam_adds_office_only_to_owner_accounts(): void
    {
        $unrelated = Customer::create([
            'name' => 'Unrelated Shopper',
            'email' => 'shopper@yoginee.test',
            'phone' => '9876543299',
            'password' => Hash::make('Password123!'),
        ])->refresh();

        $this->seed(OwnerAddressBookSeeder::class);

        $unrelated->refresh();
        $this->assertCount(0, $unrelated->addresses);

        $demoOwner = Customer::where('email', 'demo@yogineehealthcare.com')->firstOrFail();
        $labels = $demoOwner->addresses->pluck('label')->all();
        $this->assertContains('Shri Shailam', $labels);
        $this->assertContains('Office', $labels);

        $office = $demoOwner->addresses->firstWhere('label', 'Office');
        $this->assertNotNull($office);
        $this->assertSame('office', $office->address_type);
        $this->assertSame('Kolhapur', $office->city);
        $this->assertSame('', $office->pin_code ?? '');
        $this->assertFalse((bool) $office->is_default);
    }
}
