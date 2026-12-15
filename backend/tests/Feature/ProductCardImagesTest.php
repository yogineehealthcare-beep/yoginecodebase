<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductCardImagesTest extends TestCase
{
    use RefreshDatabase;

    private function statefulHeaders(): array
    {
        return [
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/',
        ];
    }

    private function createAdmin(): AdminUser
    {
        return AdminUser::create([
            'name' => 'Yoginee Admin',
            'email' => 'yogineehealthcare@gmail.com',
            'password' => Hash::make('AdminPass123!'),
            'role' => 'superadmin',
            'is_active' => true,
        ])->fresh();
    }

    /**
     * Build a valid minimal 1x1 VP8X/VP8L WebP payload dynamically when GD WebP is unavailable.
     */
    private function makeWebpUploadedFile(string $name, int $width = 900, int $height = 737): UploadedFile
    {
        if (function_exists('imagecreatetruecolor') && function_exists('imagewebp')) {
            $tmp = tempnam(sys_get_temp_dir(), 'webp_');
            $im = imagecreatetruecolor($width, $height);
            $bg = imagecolorallocate($im, 18, 52, 16);
            imagefill($im, 0, 0, $bg);
            imagewebp($im, $tmp, 80);
            imagedestroy($im);

            return new UploadedFile($tmp, $name, 'image/webp', null, true);
        }

        // Fall back to PNG fake if GD webp is absent in test runtime
        return UploadedFile::fake()->image(str_replace('.webp', '.png', $name), $width, $height);
    }

    public function test_unauthenticated_and_customer_requests_are_rejected(): void
    {
        Storage::fake('public');

        $file = UploadedFile::fake()->image('desktop-card.png', 1000, 1100);

        $this->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $file,
                'folder' => 'products',
                'target' => 'desktop',
            ])
            ->assertStatus(401);

        $customer = Customer::create([
            'name' => 'Customer',
            'email' => 'cust@yoginee.test',
            'phone' => '9876543210',
            'password' => Hash::make('Secret123!'),
        ]);

        $this->actingAs($customer, 'customer')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $file,
                'folder' => 'products',
                'target' => 'desktop',
            ])
            ->assertStatus(401);
    }

    public function test_product_card_upload_validates_mime_and_5mb_limit(): void
    {
        Storage::fake('public');
        $admin = $this->createAdmin();

        // Reject > 5 MB upload for product card target
        $oversize = UploadedFile::fake()->create('huge.png', 5200, 'image/png');
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/media', [
                'file' => $oversize,
                'folder' => 'products',
                'target' => 'desktop',
            ])
            ->assertStatus(422);

        // Reject unsafe SVG/PHP disguise
        $unsafeTmp = tempnam(sys_get_temp_dir(), 'svg_');
        file_put_contents($unsafeTmp, '<svg onload="alert(1)"></svg>');
        $unsafe = new UploadedFile($unsafeTmp, 'bad.png', 'image/png', null, true);
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/media', [
                'file' => $unsafe,
                'folder' => 'products',
                'target' => 'mobile',
            ])
            ->assertStatus(422);
        @unlink($unsafeTmp);

        // Accept valid desktop PNG + mobile WebP/JPEG within 5 MB with detected dims
        $desktopFile = UploadedFile::fake()->image('desktop-card.png', 1000, 1100);
        $dRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $desktopFile,
                'folder' => 'products',
                'target' => 'desktop',
                'targetWidth' => 273,
                'targetHeight' => 300,
            ]);
        $dRes->assertStatus(201);
        $this->assertSame(1000, $dRes->json('data.width'));
        $this->assertSame(1100, $dRes->json('data.height'));
        $this->assertNull($dRes->json('data.dimensionWarning'));
        Storage::disk('public')->assertExists($dRes->json('data.path'));

        $mobileFile = $this->makeWebpUploadedFile('mobile-card.webp', 900, 737);
        $mRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $mobileFile,
                'folder' => 'products',
                'target' => 'mobile',
                'targetWidth' => 165,
                'targetHeight' => 135,
            ]);
        $mRes->assertStatus(201);
        $this->assertNull($mRes->json('data.dimensionWarning'));
        Storage::disk('public')->assertExists($mRes->json('data.path'));

        // Mismatched aspect ratio triggers helpful dimensionWarning without failing upload
        $mismatchFile = UploadedFile::fake()->image('wrong-ratio.jpg', 800, 800);
        $wRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', [
                'file' => $mismatchFile,
                'folder' => 'products',
                'target' => 'mobile',
                'targetWidth' => 165,
                'targetHeight' => 135,
            ]);
        $wRes->assertStatus(201);
        $this->assertStringContainsString('Aspect ratio mismatch', (string) $wRes->json('data.dimensionWarning'));
    }

    public function test_product_card_images_persist_and_preserve_original_gallery_images(): void
    {
        Storage::fake('public');
        $admin = $this->createAdmin();

        $cat = Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        Storage::disk('public')->put('uploads/original-product.jpg', 'orig');
        Storage::disk('public')->put('products/desktop-v1.png', 'd1');
        Storage::disk('public')->put('products/desktop-v2.png', 'd2');
        Storage::disk('public')->put('products/mobile-v1.png', 'm1');

        $createRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/products', [
                'name' => 'Yoginee Bhringa Hair Oil',
                'slug' => 'yoginee-bhringa-hair-oil',
                'sku' => 'YH-TEST-100',
                'categoryId' => (string) $cat->id,
                'description' => 'Ayurvedic oil.',
                'mrpPaise' => 29900,
                'pricePaise' => 24900,
                'stock' => 50,
                'images' => ['/storage/uploads/original-product.jpg'],
                'desktopCardImage' => '/storage/products/desktop-v1.png',
                'mobileCardImage' => '/storage/products/mobile-v1.png',
                'status' => 'published',
            ]);
        $createRes->assertStatus(201);
        $productId = $createRes->json('data.id');

        // Storefront API exposes responsive card URLs + original gallery untouched
        $publicRes = $this->getJson('/api/v1/products/yoginee-bhringa-hair-oil');
        $publicRes->assertStatus(200);
        $this->assertSame('/storage/products/desktop-v1.png', $publicRes->json('data.desktopCardImage'));
        $this->assertSame('/storage/products/mobile-v1.png', $publicRes->json('data.mobileCardImage'));
        $this->assertSame(['/storage/uploads/original-product.jpg'], $publicRes->json('data.images'));

        // Failed update (validation error) preserves existing card images & files
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/products/{$productId}", [
                'variants' => [['mrpPaise' => -5, 'pricePaise' => 100, 'stock' => 1]],
            ])
            ->assertStatus(422);
        Storage::disk('public')->assertExists('products/desktop-v1.png');
        Storage::disk('public')->assertExists('products/mobile-v1.png');

        // Replace ONLY desktop card image; supersedes desktop-v1, keeps mobile-v1 & original-product.jpg
        $updateRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/products/{$productId}", [
                'desktopCardImage' => '/storage/products/desktop-v2.png',
            ]);
        $updateRes->assertStatus(200);
        $this->assertSame('/storage/products/desktop-v2.png', $updateRes->json('data.desktopCardImage'));
        $this->assertSame('/storage/products/mobile-v1.png', $updateRes->json('data.mobileCardImage'));

        Storage::disk('public')->assertMissing('products/desktop-v1.png');
        Storage::disk('public')->assertExists('products/desktop-v2.png');
        Storage::disk('public')->assertExists('products/mobile-v1.png');
        Storage::disk('public')->assertExists('uploads/original-product.jpg');

        // Remove mobile card image (set null) deletes mobile-v1, keeps desktop-v2 & original-product.jpg
        $removeRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/products/{$productId}", [
                'mobileCardImage' => null,
            ]);
        $removeRes->assertStatus(200);
        $this->assertNull($removeRes->json('data.mobileCardImage'));
        $this->assertSame('/storage/products/desktop-v2.png', $removeRes->json('data.desktopCardImage'));
        Storage::disk('public')->assertMissing('products/mobile-v1.png');
        Storage::disk('public')->assertExists('products/desktop-v2.png');
        Storage::disk('public')->assertExists('uploads/original-product.jpg');

        // Even if a product once pointed desktop_card_image at original-product.jpg and switches away, original stays
        Product::where('id', $productId)->update(['desktop_card_image' => 'uploads/original-product.jpg']);
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/products/{$productId}", [
                'desktopCardImage' => '/storage/products/desktop-v2.png',
            ])
            ->assertStatus(200);
        Storage::disk('public')->assertExists('uploads/original-product.jpg');
    }
}
