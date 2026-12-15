<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\BotanicalIngredient;
use App\Models\Customer;
use App\Models\DoctorProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BotanicalsAndDoctorCmsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(\Database\Seeders\CatalogSeeder::class);
        $this->seed(\Database\Seeders\BotanicalAndDoctorSeeder::class);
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

    public function test_botanicals_crud_reorder_toggle_and_auth_protection(): void
    {
        // Public endpoint returns the 10 initial seeded packaging botanicals
        $publicRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/botanicals');
        $publicRes->assertStatus(200);
        $this->assertCount(10, $publicRes->json('data'));
        $this->assertEquals('Bhringaraja', $publicRes->json('data.0.name'));
        $this->assertEquals('2.0 mg', $publicRes->json('data.0.quantity'));

        // Customer / unauthenticated access to admin botanicals blocked
        $this->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/botanicals', [
                'name' => 'Neem',
                'scientificName' => 'Azadirachta Indica',
                'tagline' => 'Scalp Purifier',
                'description' => 'Traditional cleansing botanical.',
            ])
            ->assertStatus(401);

        $customer = Customer::create([
            'name' => 'Customer Test',
            'email' => 'customer@yoginee.test',
            'phone' => '9876543210',
            'password' => Hash::make('Secret123!'),
        ]);
        $this->actingAs($customer, 'customer')
            ->withHeaders($this->statefulHeaders())
            ->getJson('/api/v1/admin/botanicals')
            ->assertStatus(401);

        // Admin creates a 5th botanical
        $admin = $this->createAdmin();
        $createdRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/botanicals', [
                'name' => 'Hibiscus',
                'scientificName' => 'Hibiscus Rosa-Sinensis',
                'tagline' => 'Root Strengthening Flower',
                'description' => 'Nourishes scalp circulation and imparts vibrant shine.',
                'isActive' => true,
            ]);
        $createdRes->assertStatus(201);
        $createdId = $createdRes->json('data.id');

        // Reorder new herb to top and disable Til Oil
        $all = BotanicalIngredient::orderBy('sort_order')->get();
        $ids = $all->pluck('id')->map(fn ($v) => (string) $v)->values()->all();
        $newIds = array_values(array_merge([$createdId], array_filter($ids, fn ($v) => $v !== $createdId)));

        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->postJson('/api/v1/admin/botanicals/reorder', ['ids' => $newIds])
            ->assertStatus(200);

        $thilaOil = BotanicalIngredient::where('name', 'Thila Taila')->firstOrFail();
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson("/api/v1/admin/botanicals/{$thilaOil->id}", ['isActive' => false])
            ->assertStatus(200)
            ->assertJsonPath('data.isActive', false);

        // Public returns only active items in updated sort order (Hibiscus first, Thila Taila omitted)
        $afterPublic = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/botanicals');
        $afterPublic->assertStatus(200);
        $names = collect($afterPublic->json('data'))->pluck('name')->all();
        $this->assertEquals('Hibiscus', $names[0]);
        $this->assertNotContains('Thila Taila', $names);

        // Delete Hibiscus cleanly
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->deleteJson("/api/v1/admin/botanicals/{$createdId}")
            ->assertStatus(204);
        $this->assertDatabaseMissing('botanical_ingredients', ['id' => (int) $createdId]);
    }

    public function test_doctor_profile_seeded_defaults_update_upload_and_visibility_toggle(): void
    {
        Storage::fake('public');

        // Public endpoint initially returns Dr. Amol Magadum with DOCTOR role and B.A.M.S. | M.D. (Ayurveda)
        $publicRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/doctor-profile');
        $publicRes->assertStatus(200);
        $publicRes->assertJsonPath('data.fullName', 'Dr. Amol Magadum');
        $publicRes->assertJsonPath('data.designation', 'DOCTOR');
        $publicRes->assertJsonPath('data.qualifications', 'B.A.M.S. | M.D. (Ayurveda)');
        $publicRes->assertJsonPath('data.isVisible', true);

        $admin = $this->createAdmin();
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0ioAAAAASUVORK5CYII=');
        $photo = UploadedFile::fake()->createWithContent('doctor-portrait.png', $pngBytes);

        $updateRes = $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->post('/api/v1/admin/doctor-profile', [
                'sectionHeading' => 'Guided By Clinical Ayurveda',
                'fullName' => 'Dr. Amol Magadum',
                'qualifications' => 'B.A.M.S., M.D. (Ayurveda)',
                'experience' => 'Ayurvedic Physician',
                'photo' => $photo,
                'isVisible' => '1',
            ]);
        $updateRes->assertStatus(200);
        $updateRes->assertJsonPath('data.sectionHeading', 'Guided By Clinical Ayurveda');
        $updateRes->assertJsonPath('data.experience', 'Ayurvedic Physician');
        $storedPath = $updateRes->json('data.photoPath');
        $this->assertStringStartsWith('doctor/', $storedPath);
        Storage::disk('public')->assertExists($storedPath);

        // Hide doctor profile -> public endpoint returns null
        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->putJson('/api/v1/admin/doctor-profile', [
                'isVisible' => false,
            ])
            ->assertStatus(200);

        $hiddenRes = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/doctor-profile');
        $hiddenRes->assertStatus(200);
        $this->assertNull($hiddenRes->json('data'));
    }

    public function test_site_settings_persists_cms_config(): void
    {
        $admin = $this->createAdmin();

        $cmsConfig = [
            'navigation' => [
                'brandText' => 'Yoginee Ayurveda',
                'homeLabel' => 'START',
            ],
            'botanicalsSection' => [
                'eyebrow' => 'PURE HERBS',
                'title' => 'Active Botanicals',
                'subtitle' => 'Cold-pressed herbal oils.',
            ],
            'businessAddresses' => [
                'officeLabel' => 'Office',
                'officeAddress' => 'Unit 304, Indu Dreams Building, Kolhapur, Maharashtra, India.',
                'officePin' => '416008',
                'pharmacyLabel' => 'Pharmacy',
                'pharmacyName' => 'M/s. Shri Shailam Ayurvedic Pharmacy',
                'pharmacyAddress' => 'Plot No. 111, Nippani – 591237, Karnataka, India.',
            ],
            'footer' => [
                'brandTitle' => 'SHRI SHAILAM',
                'closingNote' => 'Rooted in tradition.',
            ],
        ];

        $this->actingAs($admin, 'admin')
            ->withHeaders($this->statefulHeaders())
            ->patchJson('/api/v1/admin/settings', ['cmsConfig' => $cmsConfig])
            ->assertStatus(200)
            ->assertJsonPath('data.cmsConfig.navigation.brandText', 'Yoginee Ayurveda')
            ->assertJsonPath('data.cmsConfig.botanicalsSection.title', 'Active Botanicals')
            ->assertJsonPath('data.cmsConfig.businessAddresses.officeAddress', 'Unit 304, Indu Dreams Building, Kolhapur, Maharashtra, India.');

        $publicSettings = $this->withHeaders($this->statefulHeaders())->getJson('/api/v1/settings/public');
        $publicSettings->assertStatus(200);
        $publicSettings->assertJsonPath('data.cmsConfig.businessAddresses.officePin', '416008');
        $publicSettings->assertJsonPath('data.cmsConfig.footer.closingNote', 'Rooted in tradition.');
    }
}
