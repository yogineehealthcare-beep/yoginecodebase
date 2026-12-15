<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductMediaGalleryTest extends TestCase
{
    use RefreshDatabase;

    private function statefulHeaders(): array
    {
        return ['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'];
    }

    private function adminUser(): AdminUser
    {
        return AdminUser::create([
            'name' => 'Media Admin',
            'email' => 'mediaadmin@yogineehealthcare.com',
            'password' => Hash::make('Password123!'),
            'role' => 'admin',
        ])->refresh();
    }

    public function test_admin_can_manage_ordered_multiple_images_and_videos_persistently(): void
    {
        Storage::fake('public');
        $admin = $this->adminUser();
        $category = Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'description' => 'Ayurvedic hair rituals',
            'image' => '',
            'sort_order' => 1,
            'is_active' => true,
        ]);

        // Upload 2 images and 2 videos cleanly (valid minimal PNG header bytes for getimagesize)
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
        $img1 = UploadedFile::fake()->createWithContent('front.png', $pngBytes);
        $img2 = UploadedFile::fake()->createWithContent('back.png', $pngBytes);
        $vid1 = UploadedFile::fake()->create('demo1.mp4', 256, 'video/mp4');
        $vid2 = UploadedFile::fake()->create('demo2.webm', 256, 'video/webm');

        $u1 = $this->actingAs($admin, 'admin')->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', ['file' => $img1, 'folder' => 'products'])->assertStatus(201)->json('data.url');
        $u2 = $this->actingAs($admin, 'admin')->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', ['file' => $img2, 'folder' => 'products'])->assertStatus(201)->json('data.url');
        $v1 = $this->actingAs($admin, 'admin')->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', ['file' => $vid1, 'folder' => 'products'])->assertStatus(201)->json('data.url');
        $v2 = $this->actingAs($admin, 'admin')->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/media', ['file' => $vid2, 'folder' => 'products'])->assertStatus(201)->json('data.url');

        // Create product with interleaved order: [img1, vid1, img2(primary), vid2(disabled)]
        $createRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/products', [
                'name' => 'Multi Media Herbal Oil',
                'slug' => 'multi-media-herbal-oil',
                'sku' => 'YH-MEDIA-1',
                'categoryId' => (int) $category->id,
                'description' => 'Rich classical formulation with full multi-media showcase.',
                'shortDescription' => 'Pure botanical oil',
                'ingredients' => 'Bhringraj, Til Oil',
                'usage' => 'Massage gently',
                'safetyInfo' => 'External use',
                'mrpPaise' => 49900,
                'pricePaise' => 39900,
                'stock' => 25,
                'images' => [$u2, $u1],
                'mediaItems' => [
                    ['id' => 'm1', 'type' => 'image', 'url' => $u1, 'sortOrder' => 0, 'isEnabled' => true, 'isPrimary' => false],
                    ['id' => 'm2', 'type' => 'video', 'url' => $v1, 'sortOrder' => 1, 'isEnabled' => true, 'isPrimary' => false],
                    ['id' => 'm3', 'type' => 'image', 'url' => $u2, 'sortOrder' => 2, 'isEnabled' => true, 'isPrimary' => true],
                    ['id' => 'm4', 'type' => 'video', 'url' => $v2, 'sortOrder' => 3, 'isEnabled' => false, 'isPrimary' => false],
                ],
                'status' => 'published',
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.images.0', $u2) // Primary thumbnail leads derived images[]
            ->assertJsonPath('data.videoUrl', $v1)
            ->assertJsonPath('data.mediaItems.0.id', 'm1')
            ->assertJsonPath('data.mediaItems.1.type', 'video')
            ->assertJsonPath('data.mediaItems.2.isPrimary', true)
            ->assertJsonPath('data.mediaItems.3.isEnabled', false);

        $productId = $createRes->json('data.id');

        // Reorder media on PATCH (vid1 first, then img2 primary) and confirm persistence on reload
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/products/{$productId}", [
                'mediaItems' => [
                    ['id' => 'm2', 'type' => 'video', 'url' => $v1, 'sortOrder' => 0, 'isEnabled' => true, 'isPrimary' => false],
                    ['id' => 'm3', 'type' => 'image', 'url' => $u2, 'sortOrder' => 1, 'isEnabled' => true, 'isPrimary' => true],
                    ['id' => 'm1', 'type' => 'image', 'url' => $u1, 'sortOrder' => 2, 'isEnabled' => true, 'isPrimary' => false],
                ],
            ])
            ->assertStatus(200);

        $publicRes = $this->getJson('/api/v1/products/multi-media-herbal-oil')->assertStatus(200);
        $this->assertSame('m2', $publicRes->json('data.mediaItems.0.id'));
        $this->assertSame('video', $publicRes->json('data.mediaItems.0.type'));
        $this->assertSame($u2, $publicRes->json('data.images.0'));
        $this->assertNotNull(Product::find($productId));
    }
}
