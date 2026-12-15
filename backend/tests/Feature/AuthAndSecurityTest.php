<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use Tests\TestCase;

class AuthAndSecurityTest extends TestCase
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

    private function mockGoogleSocialiteUser(array $raw, ?string $email = null, string $name = 'Google Customer'): void
    {
        config([
            'services.google.client_id' => 'test-client-id.apps.googleusercontent.com',
            'services.google.client_secret' => 'test-client-secret',
            'services.google.redirect' => 'http://localhost:5173/auth/google/callback',
        ]);

        $socialiteUser = Mockery::mock(SocialiteUser::class);
        $socialiteUser->shouldReceive('getRaw')->andReturn($raw);
        $socialiteUser->shouldReceive('getId')->andReturn($raw['sub'] ?? '');
        $socialiteUser->shouldReceive('getEmail')->andReturn($email ?? ($raw['email'] ?? ''));
        $socialiteUser->shouldReceive('getName')->andReturn($name);
        $socialiteUser->shouldReceive('getAvatar')->andReturn('https://example.com/avatar.png');

        $driver = Mockery::mock();
        $driver->shouldReceive('user')->once()->andReturn($socialiteUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($driver);
    }

    public function test_customer_registration_hashes_password_and_rejects_duplicate_email(): void
    {
        $headers = $this->statefulHeaders();
        $this->withHeaders($headers)->get('/sanctum/csrf-cookie')->assertStatus(204);

        $res = $this->withHeaders($headers)->postJson('/api/v1/auth/register', [
            'name' => 'Asha Kulkarni',
            'email' => 'asha@example.com',
            'phone' => '9876543210',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
        ]);

        $res->assertCreated()
            ->assertJsonPath('data.email', 'asha@example.com')
            ->assertJsonPath('data.phone', '9876543210');

        $customer = Customer::where('email', 'asha@example.com')->firstOrFail();
        $this->assertNotEquals('StrongPass123!', $customer->password);
        $this->assertTrue(Hash::check('StrongPass123!', $customer->password));

        // Duplicate email rejected
        $dup = $this->withHeaders($headers)->postJson('/api/v1/auth/register', [
            'name' => 'Another User',
            'email' => 'ASHA@example.com',
            'phone' => '9876543211',
            'password' => 'StrongPass123!',
            'password_confirmation' => 'StrongPass123!',
        ]);
        $dup->assertStatus(422)->assertJsonValidationErrors('email');
    }

    public function test_customer_login_rejects_wrong_password_and_persists_profile_and_addresses(): void
    {
        $headers = $this->statefulHeaders();
        $customer = Customer::create([
            'name' => 'Rohan Deshmukh',
            'email' => 'rohan@example.com',
            'phone' => '9822001122',
            'password' => 'CorrectPass99!',
        ]);

        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/login', ['email' => 'rohan@example.com', 'password' => 'WrongPass'])
            ->assertStatus(422);

        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/login', ['email' => 'rohan@example.com', 'password' => 'CorrectPass99!'])
            ->assertOk()
            ->assertJsonPath('data.email', 'rohan@example.com');

        // Persist address cleanly
        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/addresses', [
                'name' => 'Rohan Deshmukh',
                'phone' => '9822001122',
                'houseNumber' => '14B',
                'street' => 'Laxmi Road',
                'area' => 'Sadashiv Peth',
                'city' => 'Pune',
                'state' => 'Maharashtra',
                'pinCode' => '411030',
            ])
            ->assertCreated();

        $this->withHeaders($headers)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonCount(1, 'data.addresses')
            ->assertJsonPath('data.addresses.0.city', 'Pune');

        // Logout invalidates session
        $this->withHeaders($headers)->postJson('/api/v1/auth/logout')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/auth/me')->assertStatus(401);
    }

    public function test_customer_cannot_access_another_customers_order(): void
    {
        $headers = $this->statefulHeaders();
        $c1 = Customer::create(['name' => 'Customer One', 'email' => 'c1@example.com', 'phone' => '9876500001', 'password' => 'Password123']);
        $c2 = Customer::create(['name' => 'Customer Two', 'email' => 'c2@example.com', 'phone' => '9876500002', 'password' => 'Password123']);

        $order = Order::create([
            'order_number' => 'YH-TEST-001',
            'customer_id' => $c1->id,
            'subtotal_paise' => 24900,
            'shipping_paise' => 4900,
            'coupon_discount_paise' => 0,
            'total_paise' => 29800,
            'payment_method' => 'cod',
            'payment_status' => 'pending',
            'refund_status' => 'none',
            'fulfillment_status' => 'placed',
            'status_history' => [],
            'shipping_address' => ['name' => 'C1', 'phone' => '9876500001', 'houseNumber' => '1', 'street' => 'S', 'area' => 'A', 'city' => 'C', 'state' => 'ST', 'pinCode' => '400001'],
        ]);

        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/login', ['email' => 'c2@example.com', 'password' => 'Password123'])
            ->assertOk();

        $this->withHeaders($headers)
            ->getJson("/api/v1/orders/{$order->id}")
            ->assertStatus(403);
    }

    public function test_google_oauth_creates_customer_only_handles_returning_user_and_rejects_invalid_state(): void
    {
        $headers = $this->statefulHeaders();

        // 1. First-time Google registration creates CUSTOMER with null password & no phone
        $this->mockGoogleSocialiteUser([
            'sub' => 'google-sub-1001',
            'email' => 'meera.google@example.com',
            'email_verified' => true,
        ], 'meera.google@example.com', 'Meera Joshi');

        $callback = $this->withHeaders($headers)->get('/auth/google/callback');
        $callback->assertRedirect('/account?complete_profile=1&next=%2Faccount');

        $customer = Customer::where('google_id', 'google-sub-1001')->firstOrFail();
        $this->assertNull($customer->password);
        $this->assertDatabaseHas('customer_social_accounts', [
            'customer_id' => $customer->id,
            'provider' => 'google',
            'provider_user_id' => 'google-sub-1001',
        ]);

        // Google customer must NEVER access admin endpoints
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(403);

        // Logout & test returning Google login
        $this->withHeaders($headers)->postJson('/api/v1/auth/logout')->assertOk();

        $this->mockGoogleSocialiteUser([
            'sub' => 'google-sub-1001',
            'email' => 'meera.google@example.com',
            'email_verified' => true,
        ], 'meera.google@example.com', 'Meera Joshi');

        $this->withHeaders($headers)->get('/auth/google/callback')->assertRedirect('/account');
        $this->withHeaders($headers)->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.email', 'meera.google@example.com');

        // Logout & test invalid state rejection
        $this->withHeaders($headers)->postJson('/api/v1/auth/logout')->assertOk();

        $driver = Mockery::mock();
        $driver->shouldReceive('user')->once()->andThrow(new InvalidStateException('Invalid state'));
        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($driver);

        $this->withHeaders($headers)->get('/auth/google/callback')->assertRedirect('/login?oauth_error=invalid_state');
        $this->withHeaders($headers)->getJson('/api/v1/auth/me')->assertStatus(401);
    }

    public function test_google_oauth_unifies_login_and_signup_by_verified_email_without_duplicates(): void
    {
        $headers = $this->statefulHeaders();
        $existing = Customer::create([
            'name' => 'Priya Sharma',
            'email' => 'priya@example.com',
            'phone' => '9811122233',
            'password' => 'PriyaSecret#1',
        ]);

        // Unverified Google email must still be rejected cleanly
        $this->mockGoogleSocialiteUser([
            'sub' => 'google-sub-unverified',
            'email' => 'priya@example.com',
            'email_verified' => false,
        ], 'priya@example.com', 'Priya Unverified');

        $this->withHeaders($headers)
            ->get('/auth/google/callback')
            ->assertRedirect('/login?oauth_error=email_unverified');
        $this->withHeaders($headers)->getJson('/api/v1/auth/me')->assertStatus(401);

        // Verified Google login for an existing email/password customer signs into existing account without duplicate
        $this->mockGoogleSocialiteUser([
            'sub' => 'google-sub-unified',
            'email' => 'priya@example.com',
            'email_verified' => true,
        ], 'priya@example.com', 'Priya Google');

        $res = $this->withHeaders($headers)->get('/auth/google/callback');
        $res->assertRedirect('/account');

        $this->withHeaders($headers)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', (string) $existing->id)
            ->assertJsonPath('data.email', 'priya@example.com')
            ->assertJsonPath('data.googleConnected', true);

        $this->assertSame(1, Customer::whereRaw('LOWER(email) = ?', ['priya@example.com'])->count());
        $this->assertSame('google-sub-unified', $existing->fresh()->google_id);
        $this->assertDatabaseHas('customer_social_accounts', [
            'customer_id' => $existing->id,
            'provider' => 'google',
            'provider_user_id' => 'google-sub-unified',
        ]);
    }

    public function test_admin_auth_rbac_and_customer_blocking(): void
    {
        $headers = $this->statefulHeaders();

        $admin = new AdminUser([
            'name' => 'Store Superadmin',
            'email' => 'superadmin@yogineehealthcare.com',
            'username' => 'superadmin',
            'password' => 'AdminStrongPass!99',
        ]);
        $admin->role = 'superadmin';
        $admin->is_active = true;
        $admin->save();

        // Unauthenticated blocked
        $this->withHeaders($headers)->getJson('/api/v1/admin/products')->assertStatus(401);

        // Wrong password rejected
        $this->withHeaders($headers)
            ->postJson('/api/v1/admin/auth/login', ['email' => 'superadmin@yogineehealthcare.com', 'password' => 'wrong'])
            ->assertStatus(422);

        // Valid admin login succeeds
        $this->withHeaders($headers)
            ->postJson('/api/v1/admin/auth/login', ['email' => 'superadmin@yogineehealthcare.com', 'password' => 'AdminStrongPass!99'])
            ->assertOk()
            ->assertJsonPath('data.role', 'superadmin');

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('data.totalProducts', Product::count());

        // Admin logout invalidates session
        $this->withHeaders($headers)->postJson('/api/v1/admin/auth/logout')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/admin/auth/me')->assertStatus(401);
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(401);
    }

    private function mockAdminGoogleSocialiteUser(array $raw, ?string $email = null, string $name = 'Yoginee Admin'): void
    {
        $adminRedirect = 'http://localhost:5173/auth/admin/google/callback';
        config([
            'services.google.client_id' => 'test-client-id.apps.googleusercontent.com',
            'services.google.client_secret' => 'test-client-secret',
            'services.google.redirect' => 'http://localhost:5173/auth/google/callback',
            'services.google.admin_redirect' => $adminRedirect,
            'services.google.admin_email' => 'yogineehealthcare@gmail.com',
        ]);

        $socialiteUser = Mockery::mock(SocialiteUser::class);
        $socialiteUser->shouldReceive('getRaw')->andReturn($raw);
        $socialiteUser->shouldReceive('getId')->andReturn($raw['sub'] ?? '');
        $socialiteUser->shouldReceive('getEmail')->andReturn($email ?? ($raw['email'] ?? ''));
        $socialiteUser->shouldReceive('getName')->andReturn($name);
        $socialiteUser->shouldReceive('getAvatar')->andReturn('https://example.com/admin-avatar.png');

        $driver = Mockery::mock();
        $driver->shouldReceive('redirectUrl')->with($adminRedirect)->once()->andReturnSelf();
        $driver->shouldReceive('user')->once()->andReturn($socialiteUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($driver);
    }

    public function test_exclusive_admin_google_oauth_authenticates_authorized_admin_and_blocks_all_others(): void
    {
        $headers = $this->statefulHeaders();

        // Provision the authorized admin row beforehand in admins table (never auto-created by OAuth)
        $authorizedAdmin = new AdminUser([
            'name' => 'Yoginee Healthcare Admin',
            'email' => 'yogineehealthcare@gmail.com',
            'username' => 'yogineehealthcare',
            'password' => 'RandomHighEntropy#991',
        ]);
        $authorizedAdmin->role = 'superadmin';
        $authorizedAdmin->is_active = true;
        $authorizedAdmin->save();

        $initialAdminCount = AdminUser::count();

        // 1. Unauthorized Gmail account must be rejected with HTTP 403 and never create an AdminUser
        $this->mockAdminGoogleSocialiteUser([
            'sub' => 'google-admin-unauth-1',
            'email' => 'other.person@gmail.com',
            'email_verified' => true,
        ], 'other.person@gmail.com', 'Other Person');

        $this->withHeaders($headers)
            ->get('/auth/admin/google/callback')
            ->assertStatus(403);

        $this->assertSame($initialAdminCount, AdminUser::count());
        $this->assertDatabaseHas('admin_activities', [
            'action' => 'Admin Google Login Rejected',
        ]);
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(401);

        // 2. Unverified Google email must be rejected with HTTP 403 even if email matches
        $this->mockAdminGoogleSocialiteUser([
            'sub' => 'google-admin-unverified',
            'email' => 'yogineehealthcare@gmail.com',
            'email_verified' => false,
        ], 'yogineehealthcare@gmail.com', 'Unverified Admin');

        $this->withHeaders($headers)
            ->get('/auth/admin/google/callback')
            ->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(401);

        // 3. Invalid OAuth state must be rejected with HTTP 403
        $adminRedirect = 'http://localhost:5173/auth/admin/google/callback';
        $stateDriver = Mockery::mock();
        $stateDriver->shouldReceive('redirectUrl')->with($adminRedirect)->once()->andReturnSelf();
        $stateDriver->shouldReceive('user')->once()->andThrow(new InvalidStateException('Invalid state'));
        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($stateDriver);

        $this->withHeaders($headers)
            ->get('/auth/admin/google/callback')
            ->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(401);

        // 4. Customer Google session cannot access admin endpoints (403)
        $this->mockGoogleSocialiteUser([
            'sub' => 'google-customer-99',
            'email' => 'customer.google@example.com',
            'email_verified' => true,
        ], 'customer.google@example.com', 'Customer Google');

        $this->withHeaders($headers)->get('/auth/google/callback')->assertRedirect('/account?complete_profile=1&next=%2Faccount');
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(403);
        $this->withHeaders($headers)->getJson('/api/v1/admin/auth/session')->assertOk()->assertJsonPath('data', null);
        $this->withHeaders($headers)->postJson('/api/v1/auth/logout')->assertOk();

        // 5. Authorized exclusive Google admin signs in, regenerates session, keeps customer guard unauthenticated
        $this->mockAdminGoogleSocialiteUser([
            'sub' => 'google-admin-auth-1',
            'email' => 'YOGINEEHEALTHCARE@gmail.com',
            'email_verified' => true,
        ], 'YOGINEEHEALTHCARE@gmail.com', 'Yoginee Healthcare Admin');

        $successRes = $this->withHeaders($headers)->get('/auth/admin/google/callback');
        $successRes->assertRedirect('/admin');

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/auth/session')
            ->assertOk()
            ->assertJsonPath('data.email', 'yogineehealthcare@gmail.com')
            ->assertJsonPath('data.role', 'superadmin');

        // Customer auth guard must remain unauthenticated while admin guard is active
        $this->withHeaders($headers)
            ->getJson('/api/v1/auth/session')
            ->assertOk()
            ->assertJsonPath('data', null);

        $this->withHeaders($headers)
            ->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonPath('data.totalProducts', Product::count());

        $this->assertDatabaseHas('admin_activities', [
            'action' => 'Admin Google Login',
            'admin_id' => $authorizedAdmin->id,
        ]);

        // 6. Admin logout invalidates session completely
        $this->withHeaders($headers)->postJson('/api/v1/admin/auth/logout')->assertOk();
        $this->withHeaders($headers)->getJson('/api/v1/admin/auth/me')->assertStatus(401);
        $this->withHeaders($headers)->getJson('/api/v1/admin/dashboard')->assertStatus(401);

        // 7. Missing AdminUser record in admins table rejects even authorized email (never auto-creates)
        $authorizedAdmin->delete();
        $this->mockAdminGoogleSocialiteUser([
            'sub' => 'google-admin-auth-1',
            'email' => 'yogineehealthcare@gmail.com',
            'email_verified' => true,
        ], 'yogineehealthcare@gmail.com', 'Yoginee Healthcare Admin');

        $this->withHeaders($headers)
            ->get('/auth/admin/google/callback')
            ->assertStatus(403);
        $this->assertNull(AdminUser::whereRaw('LOWER(email) = ?', ['yogineehealthcare@gmail.com'])->first());
    }

    public function test_customer_address_update_preserves_session_and_returns_customer(): void
    {
        $headers = $this->statefulHeaders();
        $this->withHeaders($headers)->get('/sanctum/csrf-cookie')->assertStatus(204);

        $customer = Customer::create([
            'name' => 'Sneha Kulkarni',
            'email' => 'sneha.addr@example.com',
            'phone' => '9876543219',
            'password' => 'StrongPass123!',
        ]);

        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/login', ['email' => 'sneha.addr@example.com', 'password' => 'StrongPass123!'])
            ->assertOk();

        $created = $this->withHeaders($headers)
            ->postJson('/api/v1/auth/addresses', [
                'name' => 'Sneha Kulkarni',
                'phone' => '9876543219',
                'houseNumber' => '12',
                'street' => 'Laxmi Road',
                'area' => 'Sadashiv Peth',
                'city' => 'Pune',
                'state' => 'Maharashtra',
                'pinCode' => '411030',
            ])
            ->assertCreated();

        $addressId = $created->json('data.id');
        $created->assertJsonPath('customer.id', (string) $customer->id);

        // Update address via PATCH must keep session intact AND return updated customer envelope
        $updated = $this->withHeaders($headers)
            ->patchJson("/api/v1/auth/addresses/{$addressId}", [
                'name' => 'Sneha Kulkarni',
                'phone' => '9876543219',
                'houseNumber' => '45B',
                'street' => 'Rajarampuri 4th Lane',
                'area' => 'Rajarampuri',
                'city' => 'Kolhapur',
                'state' => 'Maharashtra',
                'pinCode' => '416008',
            ])
            ->assertOk();

        $updated->assertJsonPath('data.city', 'Kolhapur')
            ->assertJsonPath('customer.id', (string) $customer->id)
            ->assertJsonPath('customer.addresses.0.city', 'Kolhapur');

        // Session must still be authenticated after address update
        $this->withHeaders($headers)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', (string) $customer->id)
            ->assertJsonPath('data.addresses.0.pinCode', '416008');
    }
}
