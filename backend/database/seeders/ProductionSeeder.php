<?php

namespace Database\Seeders;

use App\Models\AdminUser;
use App\Models\Announcement;
use App\Models\Banner;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\DoctorProfile;
use App\Models\Faq;
use App\Models\HomepageSection;
use App\Models\PolicyPage;
use App\Models\Product;
use App\Models\SiteSetting;
use App\Services\ShippingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class ProductionSeeder extends Seeder
{
    /**
     * Seed only genuine Yoginee Healthcare catalog, branding, content, shipping,
     * and policy records. Never seeds demo placeholder products, fake reviews,
     * test customers, dummy orders, or hardcoded development admin credentials.
     */
    public function run(): void
    {
        ShippingService::ensureDefaultsSeeded();

        $hairCare = Category::firstOrCreate(
            ['slug' => 'hair-care'],
            [
                'name' => 'Hair Care',
                'description' => 'Featuring Yoginee Bhringa Hair Oil (100 ml) by Shri Shailam Ayurvedic Pharmacy.',
                'image' => '/assets/products/yoginee-bhringa-hair-oil-botanical.webp',
                'sort_order' => 1,
                'is_active' => true,
            ],
        );

        $bhringa = Product::updateOrCreate(
            ['sku' => 'YH-BHRINGA-100'],
            [
                'category_id' => $hairCare->id,
                'name' => 'Yoginee Bhringa Hair Oil (100 ml)',
                'slug' => 'yoginee-bhringa-hair-oil-100ml',
                'short_description' => "Dr. Amol Magadum's Yoginee Bhringa Hair Oil — Ayurvedic Proprietary Medicine (100 ml comb-applicator bottle).",
                'description' => 'Original Yoginee Bhringa Hair Oil manufactured by Shri Shailam Ayurvedic Pharmacy (Nippani). Packaged in a 100 ml bottle with a 5-prong scalp applicator cap.',
                'ingredients' => 'Bhringa (Bhringraj) Ayurvedic oil formulation manufactured by Shri Shailam Ayurvedic Pharmacy.',
                'usage' => 'Take an appropriate quantity (approx. 10 ml), massage softly into the scalp using the comb-applicator cap, leave overnight, and rinse gently.',
                'safety_info' => 'For external use only. Store in a cool, dry place away from direct sunlight. Perform a patch test before first use.',
                'additional_details' => 'Manufactured By: Shri Shailam Ayurvedic Pharmacy, Plot No. 111, Nippani - 591237. Pack Size: 100 ml.',
                'mrp_paise' => 29900,
                'price_paise' => 24900,
                'stock' => 100,
                'low_stock_threshold' => 10,
                'images' => ['/storage/uploads/ykSs85uAzNlQI1gg75tO2nkmth1l4Kmmzzdd5Xyf.jpg'],
                'desktop_card_image' => 'products/bhringa-hair-oil-desktop-card.webp',
                'mobile_card_image' => 'products/bhringa-hair-oil-mobile-card.webp',
                'media_items' => [
                    [
                        'id' => 'pm-img-1',
                        'url' => '/storage/uploads/ykSs85uAzNlQI1gg75tO2nkmth1l4Kmmzzdd5Xyf.jpg',
                        'type' => 'image',
                        'isEnabled' => true,
                        'isPrimary' => true,
                        'sortOrder' => 0,
                    ],
                ],
                'badge' => 'bestseller',
                'is_featured' => true,
                'is_best_seller' => true,
                'status' => 'published',
                'certificate_enabled' => true,
                'certificate_title' => 'Approved Drug List',
                'certificate_authority' => 'Government of Karnataka – Food Safety and Drugs Administration, Office of the Drugs Licensing Authority (AUS)',
                'certificate_number' => 'AUS-1044 KA/FDA-AUS/APM-01-2025',
                'certificate_issue_date' => '26-11-2025',
            ],
        );

        if ($bhringa->variants()->count() === 0) {
            $bhringa->variants()->create([
                'name' => null,
                'sku' => 'YH-BHRINGA-100',
                'mrp_paise' => 30000,
                'price_paise' => 24900,
                'stock' => 100,
                'is_default' => true,
            ]);
        }

        if (Announcement::count() === 0) {
            Announcement::create([
                'text' => 'Rooted in Ayurveda. Crafted for your everyday.',
                'is_active' => true,
                'sort_order' => 1,
            ]);
        }

        if (Coupon::where('code', 'WELCOME10')->doesntExist()) {
            Coupon::create([
                'code' => 'WELCOME10',
                'discount_type' => 'percentage',
                'discount_value' => 10,
                'min_order_paise' => 19900,
                'max_discount_paise' => 15000,
                'start_date' => now()->subDay(),
                'expiry_date' => now()->addYear(),
                'usage_limit' => 500,
                'is_active' => true,
            ]);
        }

        if (HomepageSection::count() === 0) {
            HomepageSection::insert([
                ['type' => 'categories', 'title' => 'Shop by Category', 'subtitle' => 'Explore Yoginee Ayurvedic care ranges', 'is_visible' => true, 'sort_order' => 1, 'created_at' => now(), 'updated_at' => now()],
                ['type' => 'bestSellers', 'title' => 'Best Sellers', 'subtitle' => 'Signature formulations', 'is_visible' => true, 'sort_order' => 2, 'created_at' => now(), 'updated_at' => now()],
                ['type' => 'featured', 'title' => 'Featured Formulations', 'subtitle' => 'Ayurvedic everyday essentials', 'is_visible' => true, 'sort_order' => 3, 'created_at' => now(), 'updated_at' => now()],
            ]);
        }

        if (Faq::count() === 0) {
            Faq::insert([
                ['question' => 'How do I use Yoginee Bhringa Hair Oil (100 ml)?', 'answer' => 'Take approx. 10 ml, massage gently into the scalp using the comb-applicator cap, leave overnight, and rinse gently.', 'sort_order' => 1, 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
                ['question' => 'Is Cash on Delivery (COD) available?', 'answer' => 'Yes, Cash on Delivery is available across serviceable Indian pin codes.', 'sort_order' => 2, 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
            ]);
        }

        if (PolicyPage::count() === 0) {
            PolicyPage::insert([
                ['slug' => 'privacy-policy', 'title' => 'Privacy Policy', 'content' => 'Yoginee Healthcare collects only the customer information required to maintain your account and fulfil orders.', 'created_at' => now(), 'updated_at' => now()],
                ['slug' => 'shipping-policy', 'title' => 'Shipping Policy', 'content' => 'Orders are dispatched from Nippani within 24–48 business hours. Applicable DTDC shipping charges are calculated at checkout by delivery PIN code.', 'created_at' => now(), 'updated_at' => now()],
                ['slug' => 'refund-policy', 'title' => 'Cancellation & Refund Policy', 'content' => 'Order cancellation requests may be submitted prior to dispatch from your customer account for admin review.', 'created_at' => now(), 'updated_at' => now()],
                ['slug' => 'terms-and-conditions', 'title' => 'Terms & Conditions', 'content' => 'All Ayurvedic formulations are intended for routine personal care.', 'created_at' => now(), 'updated_at' => now()],
            ]);
        }

        if (SiteSetting::count() === 0) {
            SiteSetting::create([
                'business_name' => 'Yoginee Healthcare',
                'business_email' => 'yogineehealthcare@gmail.com',
                'business_phone' => '+91 92701 45446',
                'business_address' => 'Shri Shailam Ayurvedic Pharmacy, Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani - 591237, Karnataka',
                'logo_url' => '/assets/branding/yoginee-english-logo.png',
                'shipping_charge_paise' => 4900,
                'free_shipping_threshold_paise' => 49900,
                'cod_available' => true,
                'cod_charge_paise' => 0,
                'promo_text' => 'Rooted in Ayurveda. Crafted for your everyday.',
                'announcement_enabled' => true,
                'brand_content' => [
                    'aboutTitle' => 'Rooted in Ayurvedic Tradition. Crafted with Integrity.',
                    'aboutSubtitle' => 'Yoginee Healthcare & Shri Shailam Ayurvedic Pharmacy',
                    'aboutBody' => "Yoginee Healthcare presents Dr. Amol Magadum's Yoginee Bhringa Hair Oil (100 ml), formulated and manufactured by Shri Shailam Ayurvedic Pharmacy in Nippani.",
                    'promoCards' => [],
                    'aboutHighlights' => [],
                ],
                'cms_config' => [
                    'navigation' => [
                        'brandText' => 'Yoginee Healthcare',
                    ],
                    'businessAddresses' => [
                        'officeLabel' => 'Office',
                        'officeAddress' => 'Unit 304, Third Floor, Indu Dreams Building, Castle Hotel Road, Above Arrow Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.',
                        'officePin' => null,
                        'pharmacyLabel' => 'Pharmacy',
                        'pharmacyName' => 'M/s. Shri Shailam Ayurvedic Pharmacy',
                        'pharmacyAddress' => 'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani – 591237, Karnataka, India.',
                    ],
                ],
            ]);
        }

        $this->seedLiveBanners();
        $this->call(BotanicalAndDoctorSeeder::class);
        DoctorProfile::query()->update([
            'photo_path' => 'doctor/ne7eRzjJNBleUaqkyTrk7r2d82SfY3oVMwdSYEni.png',
        ]);
        $this->call(ProductCertificateSeeder::class);
        $this->call(FinalConsolidationSeeder::class);
        $this->provisionProductionAdminFromEnv();
    }

    private function seedLiveBanners(): void
    {
        if (Banner::count() > 0) {
            return;
        }

        $liveBanners = [
            [
                'placement' => 'banner_1',
                'media_type' => 'image',
                'title' => 'how to use',
                'subheading' => 'THE ART OF EVERYDAY AYURVEDA',
                'subtitle' => "Nature's wisdom. Your ritual.",
                'description' => "Discover thoughtful Ayurvedic care for your hair,\nyour wellbeing, and the moments in between.",
                'desktop_image' => 'banners/adapted-b1-desktop-390-1796792813.png',
                'mobile_image' => 'banners/adapted-b1-mobile-1796760861.jpg',
                'desktop_backup_image' => 'banners/RPHk1WklGRJFIhXSNm264LGaC5Ff1zKLxwHjHLZW.png',
                'mobile_backup_image' => 'banners/Wb5uZxs5CwfmrPSFcqeCCYC9TSXwLJ6fzma7ki5c.png',
                'focal_point' => 'center center',
                'index_caption' => 'NATURE MEETS NURTURE',
                'button_text' => 'Discover the collection',
                'button_link' => '/shop',
                'sort_order' => 1,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
            [
                'placement' => 'banner_1',
                'media_type' => 'image',
                'title' => 'rooted in ayurveda',
                'subheading' => 'PRECISION 5-PRONG COMB APPLICATOR',
                'subtitle' => 'Direct-to-scalp botanical care.',
                'description' => "Formulated under Dr. Amol Magadum to nourish roots cleanly\nwithout synthetic fragrances or mineral oils.",
                'desktop_image' => 'banners/adapted-b4-desktop-390-1796792813.png',
                'mobile_image' => 'banners/adapted-b4-mobile-1796760861.png',
                'desktop_backup_image' => 'banners/YoY3T6viCEDF0QMacN50IcEgItRNyKZEZhT7p6vv.png',
                'mobile_backup_image' => 'banners/v4v8rJeM4iQxR0FDvtyvEOKXrCPEkQH2Cffjd2kq.png',
                'focal_point' => 'center center',
                'index_caption' => 'PURE PRODUCT SPOTLIGHT',
                'button_text' => 'Shop Bhringa Oil',
                'button_link' => '/product/yoginee-bhringa-hair-oil-100ml',
                'sort_order' => 2,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
            [
                'placement' => 'banner_1',
                'media_type' => 'image',
                'title' => 'hair growth',
                'subheading' => 'CRAFTED IN SMALL BATCHES',
                'subtitle' => 'Bhringraj, Til Oil, Amla & Brahmi.',
                'description' => "Traditional botanical care prepared carefully at\nShri Shailam Ayurvedic Pharmacy, Nippani.",
                'desktop_image' => 'banners/adapted-b5-desktop-390-1796792813.png',
                'mobile_image' => 'banners/adapted-b5-mobile-1796760861.png',
                'desktop_backup_image' => 'banners/kTDTahP4DaLZQERQhDF1A3ckONL1r514UbAEsK3V.png',
                'mobile_backup_image' => 'banners/l6NpiQjFXp4KhGiKmpeQRgFbj69TR3hSsbMXUe79.png',
                'focal_point' => 'center center',
                'index_caption' => 'AYURVEDIC LIFESTYLE',
                'button_text' => 'Explore the collection',
                'button_link' => '/shop',
                'sort_order' => 3,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
            [
                'placement' => 'banner_2',
                'media_type' => 'image',
                'title' => '',
                'subheading' => '',
                'subtitle' => '',
                'description' => '',
                'desktop_image' => 'banners/adapted-b2-desktop-1796760861.jpg',
                'mobile_image' => 'banners/Q7CMpFUZ02ZPMDnRPBwFzi6bALcfYMpLRhJbZAi5.jpg',
                'desktop_backup_image' => 'banners/7bnvn330MtEvtPvfVmFc87MiX6jL2vmdeij0s1o5.jpg',
                'mobile_backup_image' => 'banners/6a4PoiN4kMA0t9ufEei1erFi7pLEgCMkocJQel5N.jpg',
                'focal_point' => 'center center',
                'index_caption' => 'NATURE MEETS NURTURE',
                'button_text' => '',
                'button_link' => '/product/yoginee-bhringa-hair-oil-100ml',
                'sort_order' => 1,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
        ];

        foreach ($liveBanners as $banner) {
            Banner::create($banner);
        }
    }

    private function provisionProductionAdminFromEnv(): void
    {
        $adminEmail = strtolower(trim((string) env('PRODUCTION_ADMIN_EMAIL', config('services.google.admin_email', ''))));
        $adminPassword = (string) env('PRODUCTION_ADMIN_PASSWORD', '');
        $adminName = trim((string) env('PRODUCTION_ADMIN_NAME', 'Yoginee Healthcare Admin'));

        if ($adminEmail === '') {
            return;
        }

        if (AdminUser::whereRaw('LOWER(email) = ?', [$adminEmail])->exists()) {
            return;
        }

        $passwordHash = $adminPassword !== ''
            ? Hash::make($adminPassword)
            : Hash::make(bin2hex(random_bytes(24)));

        $admin = new AdminUser([
            'name' => $adminName !== '' ? $adminName : 'Yoginee Healthcare Admin',
            'username' => explode('@', $adminEmail)[0],
            'email' => $adminEmail,
            'password' => $passwordHash,
        ]);
        $admin->role = 'superadmin';
        $admin->is_active = true;
        $admin->save();
    }
}
