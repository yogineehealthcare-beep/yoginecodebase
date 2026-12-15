<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Customer;
use App\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrderCancellationRequestTest extends TestCase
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

    private function createOrderForCustomer(Customer $customer, array $overrides = []): Order
    {
        return Order::create(array_merge([
            'order_number' => Order::generateUniqueOrderNumber(),
            'customer_id' => $customer->id,
            'subtotal_paise' => 24900,
            'shipping_paise' => 3000,
            'coupon_discount_paise' => 0,
            'total_paise' => 27900,
            'payment_method' => 'cod',
            'payment_status' => 'pending',
            'refund_status' => 'none',
            'fulfillment_status' => 'placed',
            'is_confirmed' => true,
            'status_history' => [[
                'fromStatus' => '',
                'toStatus' => 'placed',
                'timestamp' => now()->toIso8601String(),
                'note' => 'Order placed',
                'actorType' => 'customer',
            ]],
            'shipping_address' => [
                'name' => $customer->name,
                'phone' => $customer->phone ?: '9876543210',
                'houseNumber' => '10',
                'street' => 'MG Road',
                'area' => 'Center',
                'city' => 'Kolhapur',
                'state' => 'Maharashtra',
                'pinCode' => '416001',
            ],
        ], $overrides));
    }

    private function createAdmin(): AdminUser
    {
        $admin = new AdminUser([
            'name' => 'Cancellation Reviewer',
            'email' => 'reviewer@yogineehealthcare.com',
            'username' => 'reviewer',
            'password' => 'StrongAdmin#2026',
        ]);
        $admin->role = 'superadmin';
        $admin->is_active = true;
        $admin->save();

        return $admin;
    }

    public function test_customer_cancellation_request_requires_reason_does_not_auto_cancel_and_prevents_duplicates(): void
    {
        $headers = $this->statefulHeaders();
        $customer = Customer::create([
            'name' => 'Rohan Desai',
            'email' => 'rohan.cancel@example.com',
            'phone' => '9876511122',
            'password' => 'Pass@1234',
        ]);
        $order = $this->createOrderForCustomer($customer);

        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/login', ['email' => 'rohan.cancel@example.com', 'password' => 'Pass@1234'])
            ->assertOk();

        // Missing or blank reason rejected (compulsory)
        $this->withHeaders($headers)
            ->postJson("/api/v1/orders/{$order->id}/cancel", ['reason' => '  '])
            ->assertStatus(422);

        // Valid request saves Cancellation Requested without changing order fulfillment_status
        $res = $this->withHeaders($headers)
            ->postJson("/api/v1/orders/{$order->id}/cancel", ['reason' => 'Ordered wrong size by mistake'])
            ->assertOk();

        $res->assertJsonPath('data.fulfillmentStatus', 'placed')
            ->assertJsonPath('data.cancellationRequest.status', 'requested')
            ->assertJsonPath('data.cancellationRequest.statusLabel', 'Cancellation Requested')
            ->assertJsonPath('data.cancellationRequest.reason', 'Ordered wrong size by mistake');

        $this->assertSame('placed', $order->fresh()->fulfillment_status);
        $this->assertDatabaseHas('order_cancellation_requests', [
            'order_id' => $order->id,
            'customer_id' => $customer->id,
            'status' => 'requested',
            'reason' => 'Ordered wrong size by mistake',
        ]);

        // Duplicate request rejected while pending
        $this->withHeaders($headers)
            ->postJson("/api/v1/orders/{$order->id}/cancel", ['reason' => 'Please cancel again'])
            ->assertStatus(422);

        // Dispatched order cannot be requested for cancellation
        $shippedOrder = $this->createOrderForCustomer($customer, ['fulfillment_status' => 'dispatched']);
        $this->withHeaders($headers)
            ->postJson("/api/v1/orders/{$shippedOrder->id}/cancel", ['reason' => 'Too late'])
            ->assertStatus(422);
    }

    public function test_admin_can_approve_and_reject_cancellation_requests(): void
    {
        $headers = $this->statefulHeaders();
        $customer = Customer::create([
            'name' => 'Kavita Patil',
            'email' => 'kavita.cancel@example.com',
            'phone' => '9876533344',
            'password' => 'Pass@1234',
        ]);
        $prepaidOrder = $this->createOrderForCustomer($customer, [
            'payment_method' => 'razorpay',
            'payment_status' => 'paid',
            'fulfillment_status' => 'accepted',
        ]);
        $rejectedOrder = $this->createOrderForCustomer($customer, [
            'fulfillment_status' => 'packed',
        ]);

        // Customer submits both requests
        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/login', ['email' => 'kavita.cancel@example.com', 'password' => 'Pass@1234'])
            ->assertOk();

        $this->withHeaders($headers)
            ->postJson("/api/v1/orders/{$prepaidOrder->id}/cancel", ['reason' => 'Duplicate order placed'])
            ->assertOk();
        $this->withHeaders($headers)
            ->postJson("/api/v1/orders/{$rejectedOrder->id}/cancel", ['reason' => 'Change of mind'])
            ->assertOk();
        $this->withHeaders($headers)->postJson('/api/v1/auth/logout')->assertOk();

        // Admin logs in
        $this->createAdmin();
        $this->withHeaders($headers)
            ->postJson('/api/v1/admin/auth/login', ['email' => 'reviewer@yogineehealthcare.com', 'password' => 'StrongAdmin#2026'])
            ->assertOk();

        // Filter pending cancellation requests in Admin Orders dashboard
        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/orders?cancellationStatus=requested')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        // Approve prepaid order cancellation -> sets status=cancelled and flags refund_status=requested
        $this->withHeaders($headers)
            ->postJson("/api/v1/admin/orders/{$prepaidOrder->id}/cancellation-request/approve", [
                'adminResponse' => 'Approved before dispatch; refund initiated.',
            ])
            ->assertOk()
            ->assertJsonPath('data.fulfillmentStatus', 'cancelled')
            ->assertJsonPath('data.refundStatus', 'requested')
            ->assertJsonPath('data.cancellationRequest.status', 'approved')
            ->assertJsonPath('data.cancellationRequest.adminResponse', 'Approved before dispatch; refund initiated.');

        // Reject packed order cancellation -> preserves packed status and records admin decision
        $this->withHeaders($headers)
            ->postJson("/api/v1/admin/orders/{$rejectedOrder->id}/cancellation-request/reject", [
                'adminResponse' => 'Already packed and handed to courier manifest.',
            ])
            ->assertOk()
            ->assertJsonPath('data.fulfillmentStatus', 'packed')
            ->assertJsonPath('data.cancellationRequest.status', 'rejected')
            ->assertJsonPath('data.cancellationRequest.adminResponse', 'Already packed and handed to courier manifest.');
    }
}
