<?php

namespace Tests\Feature;

use App\Models\AdminUser;
use App\Models\Banner;
use App\Models\BotanicalIngredient;
use App\Models\Customer;
use App\Models\DoctorProfile;
use App\Models\Order;
use App\Models\Product;
use App\Models\Review;
use App\Models\ShippingPinRule;
use App\Models\ShippingTariff;
use Database\Seeders\ProductionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductionReadinessTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_seeder_seeds_only_genuine_records_without_demo_data(): void
    {
        $this->seed(ProductionSeeder::class);

        $this->assertSame(1, Product::count());
        $product = Product::first();
        $this->assertSame('YH-BHRINGA-100', $product->sku);
        $this->assertSame(24900, $product->price_paise);
        $this->assertTrue((bool) $product->certificate_enabled);
        $this->assertSame('AUS-1044 KA/FDA-AUS/APM-01-2025', $product->certificate_number);

        $this->assertSame(0, Product::where('name', 'like', '%Demo Placeholder%')->count());
        $this->assertSame(0, Review::count());
        $this->assertSame(0, Customer::count());
        $this->assertSame(0, Order::count());
        $this->assertSame(0, AdminUser::where('email', 'admin@yogineehealthcare.com')->count());

        $this->assertSame(4, Banner::count());
        $this->assertSame(10, BotanicalIngredient::count());
        $this->assertSame(6, ShippingTariff::count());
        $this->assertGreaterThanOrEqual(190, ShippingPinRule::count());

        $doctor = DoctorProfile::first();
        $this->assertNotNull($doctor);
        $this->assertStringContainsString('Dr. Amol Magadum', $doctor->full_name);
    }

    public function test_public_disk_root_supports_symlink_free_override(): void
    {
        $tempRoot = sys_get_temp_dir().'/yoginee_storage_test_'.uniqid();
        @mkdir($tempRoot, 0777, true);

        config(['filesystems.disks.public.root' => $tempRoot]);
        Storage::forgetDisk('public');

        Storage::disk('public')->put('banners/test-asset.txt', 'ok');
        $this->assertFileExists($tempRoot.'/banners/test-asset.txt');

        @unlink($tempRoot.'/banners/test-asset.txt');
        @rmdir($tempRoot.'/banners');
        @rmdir($tempRoot);
    }

    public function test_isolated_public_index_and_htaccess_match_hostinger_layout(): void
    {
        $indexContent = file_get_contents(public_path('index.php'));
        $this->assertNotFalse($indexContent);
        $this->assertStringContainsString("dirname(__DIR__, 3).'/apps/yoginee-healthcare'", $indexContent);
        $this->assertStringContainsString('$app->usePublicPath(__DIR__)', $indexContent);

        $htaccessContent = file_get_contents(public_path('.htaccess'));
        $this->assertNotFalse($htaccessContent);
        $this->assertStringContainsString('DirectoryIndex index.php', $htaccessContent);
        $this->assertStringContainsString('yogineehealthcare\\.com', $htaccessContent);
        $this->assertStringContainsString('RewriteRule "(^|/)\\." - [F,L]', $htaccessContent);
        $this->assertStringContainsString('!^/\\.well-known/', $htaccessContent);
        $this->assertStringContainsString('RewriteRule ^ index.php [L]', $htaccessContent);
    }
}
