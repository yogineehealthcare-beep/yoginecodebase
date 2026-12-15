<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Category;
use App\Models\Product;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductCertificateTest extends TestCase
{
    use RefreshDatabase;

    private function statefulHeaders(): array
    {
        return ['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'];
    }

    public function test_seeder_associates_approved_drug_list_strictly_with_bhringa_oil_only(): void
    {
        $this->seed(CatalogSeeder::class);

        $bhringa = Product::where('slug', 'yoginee-bhringa-hair-oil-100ml')->firstOrFail();
        $cert = $bhringa->resolveCertificate();
        $this->assertNotNull($cert);
        $this->assertTrue($cert['enabled']);
        $this->assertSame('Approved Drug List', $cert['title']);
        $this->assertSame('AUS-1044 KA/FDA-AUS/APM-01-2025', $cert['number']);
        $this->assertSame('26-11-2025', $cert['issueDate']);

        $other = Product::create([
            'category_id' => $bhringa->category_id,
            'name' => 'Unrelated Herbal Wash',
            'slug' => 'unrelated-herbal-wash',
            'sku' => 'YH-WASH-01',
            'description' => 'Simple wash',
            'mrp_paise' => 29900,
            'price_paise' => 24900,
            'stock' => 20,
            'images' => ['/assets/products/yoginee-bhringa-hair-oil-main.webp'],
            'status' => 'published',
        ]);

        $this->assertNull($other->resolveCertificate());
        $this->getJson('/api/v1/products/unrelated-herbal-wash')
            ->assertOk()
            ->assertJsonPath('data.certificate', null);
    }

    public function test_admin_can_manage_product_specific_certificate_and_non_admin_is_rejected(): void
    {
        $this->seed(CatalogSeeder::class);
        $category = Category::firstOrFail();
        $admin = AdminUser::firstOrFail();

        // Unauthenticated rejected
        $this->withHeaders($this->statefulHeaders())
            ->patchJson('/api/v1/admin/products/1', ['certificate' => ['enabled' => false]])
            ->assertStatus(401);

        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/products', [
                'name' => 'Test Ayurvedic Tonic',
                'slug' => 'test-ayurvedic-tonic',
                'sku' => 'YH-TONIC-01',
                'categoryId' => $category->id,
                'description' => 'Authentic formulation.',
                'mrpPaise' => 50000,
                'pricePaise' => 39900,
                'stock' => 25,
                'images' => ['/assets/products/yoginee-bhringa-hair-oil-main.webp'],
                'certificate' => [
                    'enabled' => true,
                    'title' => 'Approved Drug List',
                    'authority' => 'Karnataka FDA (AUS)',
                    'number' => 'AUS-TEST-99',
                    'issueDate' => '26-11-2025',
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('data.certificate.enabled', true)
            ->assertJsonPath('data.certificate.number', 'AUS-TEST-99');
    }
}
