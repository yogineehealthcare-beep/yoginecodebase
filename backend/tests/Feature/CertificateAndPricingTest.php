<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Certificate;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CertificateAndPricingTest extends TestCase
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

    private function createAdmin(): AdminUser
    {
        $admin = AdminUser::create([
            'name' => 'Yoginee Admin',
            'email' => 'yogineehealthcare@gmail.com',
            'password' => Hash::make('AdminPass123!'),
            'role' => 'superadmin',
            'is_active' => true,
        ]);

        return $admin->fresh();
    }

    public function test_public_certificates_returns_only_published_entries_in_sort_order(): void
    {
        // Initially zero certificates — nothing fabricated is returned
        $emptyRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/certificates');
        $emptyRes->assertStatus(200);
        $this->assertCount(0, $emptyRes->json('data'));

        $second = Certificate::create([
            'title' => 'ISO 9001 Quality Management',
            'issuing_organization' => 'ISO Accreditation Body',
            'issued_date' => 'January 2025',
            'description' => 'Certified manufacturing process quality.',
            'image_path' => '/assets/logo.png',
            'pdf_path' => null,
            'sort_order' => 2,
            'is_published' => true,
        ]);

        Certificate::create([
            'title' => 'Internal Draft Certificate',
            'issuing_organization' => 'Draft Authority',
            'issued_date' => 'February 2025',
            'description' => 'Should never leak while unpublished.',
            'sort_order' => 1,
            'is_published' => false,
        ]);

        $first = Certificate::create([
            'title' => 'AYUSH GMP Compliance',
            'issuing_organization' => 'Department of AYUSH',
            'issued_date' => 'December 2024',
            'description' => 'Good Manufacturing Practices verification.',
            'image_path' => '/assets/logo.png',
            'sort_order' => 1,
            'is_published' => true,
        ]);

        $publicRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/certificates');
        $publicRes->assertStatus(200);
        $items = $publicRes->json('data');

        $this->assertCount(2, $items);
        $this->assertEquals((string) $first->id, $items[0]['id']);
        $this->assertEquals((string) $second->id, $items[1]['id']);
        $this->assertEquals('AYUSH GMP Compliance', $items[0]['title']);
    }

    public function test_non_admin_and_unauthenticated_cannot_manage_certificates(): void
    {
        $this->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/admin/certificates')
            ->assertStatus(401);

        $customer = Customer::create([
            'name' => 'Customer One',
            'email' => 'customer@example.com',
            'phone' => '9876543210',
            'password' => Hash::make('Password123!'),
        ])->fresh();

        $this->actingAs($customer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/certificates', [
                'title' => 'Fake Cert',
                'issuingOrganization' => 'None',
            ])
            ->assertStatus(403);
    }

    public function test_admin_can_crud_reorder_toggle_publish_and_upload_certificate_pdf_and_image(): void
    {
        Storage::fake('public');
        $admin = $this->createAdmin();

        // Valid 1x1 PNG binary (does not require GD PHP extension in test runner)
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0ioAAAAASUVORK5CYII=');
        $pngFile = UploadedFile::fake()->createWithContent('cert-award.png', $pngBytes);
        $pdfBytes = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF";
        $pdfFile = UploadedFile::fake()->createWithContent('ayush-cert.pdf', $pdfBytes);

        // 1. Upload image and PDF safely
        $imgUpload = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $pngFile,
                'folder' => 'certificates',
            ]);
        $imgUpload->assertStatus(201);
        $imageUrl = $imgUpload->json('data.url');

        $pdfUpload = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $pdfFile,
                'folder' => 'certificates',
            ]);
        $pdfUpload->assertStatus(201);
        $pdfUrl = $pdfUpload->json('data.url');

        // Reject invalid disguised PHP PDF
        $badPdf = UploadedFile::fake()->createWithContent('shell.pdf', '<?php echo "bad"; ?>');
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/media', [
                'file' => $badPdf,
                'folder' => 'certificates',
            ])
            ->assertStatus(422);

        // 2. Create two certificates via Admin API
        $c1 = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/certificates', [
                'title' => 'Ayurvedic Pharmacy License',
                'issuingOrganization' => 'State AYUSH Directorate',
                'issuedDate' => '2024',
                'description' => 'Authentic manufacturing license.',
                'imageUrl' => $imageUrl,
                'pdfUrl' => $pdfUrl,
                'isPublished' => true,
            ])
            ->assertStatus(201)
            ->json('data');

        $c2 = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/certificates', [
                'title' => 'Herbal Excellence Recognition',
                'issuingOrganization' => 'Belagavi Ayurveda Forum',
                'issuedDate' => '2025',
                'description' => 'Community wellness recognition.',
                'isPublished' => false,
            ])
            ->assertStatus(201)
            ->json('data');

        // 3. Publish second, reorder [c2, c1], edit first, then delete second
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/certificates/{$c2['id']}", ['isPublished' => true])
            ->assertStatus(200);

        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/certificates/reorder', [
                'ids' => [$c2['id'], $c1['id']],
            ])
            ->assertStatus(200);

        $publicList = $this->getJson('/api/v1/certificates')->assertStatus(200)->json('data');
        $this->assertEquals([$c2['id'], $c1['id']], array_column($publicList, 'id'));

        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->deleteJson("/api/v1/admin/certificates/{$c2['id']}")
            ->assertStatus(204);

        $afterDelete = $this->getJson('/api/v1/certificates')->assertStatus(200)->json('data');
        $this->assertCount(1, $afterDelete);
        $this->assertEquals($c1['id'], $afterDelete[0]['id']);
    }

    public function test_product_discount_math_and_server_order_total_integrity(): void
    {
        $product = Product::firstOrFail();
        $variant = ProductVariant::where('product_id', $product->id)->firstOrFail();

        // ₹499 MRP -> ₹349 selling price = 30% OFF
        $product->update(['mrp_paise' => 49900, 'price_paise' => 34900]);
        $variant->update(['mrp_paise' => 49900, 'price_paise' => 34900, 'stock' => 25]);

        $res = $this->getJson('/api/v1/products')->assertStatus(200);
        $apiProd = $res->json('data.0');
        $this->assertEquals(49900, $apiProd['mrpPaise']);
        $this->assertEquals(34900, $apiProd['pricePaise']);
        $this->assertEquals(30, $apiProd['discountPercent']);
        $this->assertEquals(30, $apiProd['variants'][0]['discountPercent']);

        // Selling price >= MRP must produce 0% discount (never negative or bogus discount)
        $product->update(['mrp_paise' => 34900, 'price_paise' => 49900]);
        $variant->update(['mrp_paise' => 34900, 'price_paise' => 49900]);
        $noDisc = $this->getJson('/api/v1/products')->assertStatus(200)->json('data.0');
        $this->assertEquals(0, $noDisc['discountPercent']);

        // Reset back to 499 -> 349 and verify server ignores client price tampering on order creation
        $product->update(['mrp_paise' => 49900, 'price_paise' => 34900]);
        $variant->update(['mrp_paise' => 49900, 'price_paise' => 34900]);

        $customer = Customer::create([
            'name' => 'Buyer One',
            'email' => 'buyer@example.com',
            'phone' => '9876543211',
            'password' => Hash::make('Password123!'),
        ])->fresh();

        $orderRes = $this->actingAs($customer, 'web')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/orders', [
                'items' => [[
                    'productId' => (string) $product->id,
                    'variantId' => (string) $variant->id,
                    'quantity' => 2,
                    'pricePaise' => 100, // tampered client price — must be ignored!
                    'mrpPaise' => 100,
                ]],
                'shippingAddress' => [
                    'name' => 'Buyer One',
                    'phone' => '9876543211',
                    'houseNumber' => '12A',
                    'street' => 'MG Road',
                    'area' => 'Tilakwadi',
                    'city' => 'Belagavi',
                    'state' => 'Karnataka',
                    'pinCode' => '590006',
                ],
                'paymentMethod' => 'cod',
            ])
            ->assertStatus(201);

        $orderData = $orderRes->json('data');
        // 2 * ₹349 = ₹698 = 69800 paise (>= 49900 threshold => free shipping + 0 COD in seeder)
        $this->assertEquals(69800, $orderData['subtotalPaise']);
        $this->assertEquals(34900, $orderData['items'][0]['pricePaise']);
        $this->assertEquals(49900, $orderData['items'][0]['mrpPaise']);
    }

    public function test_public_active_coupons_endpoint_excludes_inactive_and_expired(): void
    {
        \App\Models\Coupon::create([
            'code' => 'EXPIRED50',
            'discount_type' => 'fixed',
            'discount_value' => 5000,
            'min_order_paise' => 10000,
            'start_date' => now()->subMonth(),
            'expiry_date' => now()->subDay(),
            'usage_limit' => 100,
            'is_active' => true,
        ]);

        \App\Models\Coupon::create([
            'code' => 'HIDDEN20',
            'discount_type' => 'percentage',
            'discount_value' => 20,
            'min_order_paise' => 10000,
            'start_date' => now()->subDay(),
            'expiry_date' => now()->addMonth(),
            'usage_limit' => 100,
            'is_active' => false,
        ]);

        $res = $this->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/coupons/active')
            ->assertStatus(200);

        $codes = array_column($res->json('data'), 'code');
        $this->assertContains('WELCOME10', $codes);
        $this->assertNotContains('EXPIRED50', $codes);
        $this->assertNotContains('HIDDEN20', $codes);
    }
}
