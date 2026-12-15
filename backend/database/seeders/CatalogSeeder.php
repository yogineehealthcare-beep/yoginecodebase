<?php

namespace Database\Seeders;

use App\Models\AdminUser;
use App\Models\Announcement;
use App\Models\Banner;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\Faq;
use App\Models\HomepageSection;
use App\Models\PolicyPage;
use App\Models\Product;
use App\Models\Review;
use App\Models\ReviewMedia;
use App\Models\SiteSetting;
use App\Services\ShippingService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class CatalogSeeder extends Seeder
{
    public function run(): void
    {
        ShippingService::ensureDefaultsSeeded();

        if (Category::count() > 0) {
            $this->seedBannersAndReviews();
            return;
        }

        $hair = Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'description' => 'Featuring Yoginee Bhringa Hair Oil (100 ml) by Shri Shailam Ayurvedic Pharmacy.',
            'image' => '/assets/products/yoginee-bhringa-hair-oil-botanical.webp',
            'sort_order' => 1,
            'is_active' => true,
        ]);

        $skin = Category::create([
            'name' => 'Skin Care',
            'slug' => 'skin-care',
            'description' => 'Botanical skin care essentials.',
            'image' => '/placeholder-category.svg',
            'sort_order' => 2,
            'is_active' => true,
        ]);

        $wellness = Category::create([
            'name' => 'Ayurvedic Wellness',
            'slug' => 'ayurvedic-wellness',
            'description' => 'Daily Ayurvedic wellbeing blends.',
            'image' => '/placeholder-category.svg',
            'sort_order' => 3,
            'is_active' => true,
        ]);

        $bhringa = Product::create([
            'category_id' => $hair->id,
            'name' => 'Yoginee Bhringa Hair Oil (100 ml)',
            'slug' => 'yoginee-bhringa-hair-oil-100ml',
            'sku' => 'YH-BHRINGA-100',
            'short_description' => "Dr. Amol Magadum's Yoginee Bhringa Hair Oil — Ayurvedic Proprietary Medicine (100 ml comb-applicator bottle).",
            'description' => 'Original Yoginee Bhringa Hair Oil manufactured by Shri Shailam Ayurvedic Pharmacy (Nippani). Packaged in a 100 ml bottle with a 5-prong scalp applicator cap.',
            'ingredients' => 'Bhringa (Bhringraj) Ayurvedic oil formulation manufactured by Shri Shailam Ayurvedic Pharmacy.',
            'usage' => 'Take an appropriate quantity (approx. 10 ml), massage softly into the scalp using the comb-applicator cap, leave overnight, and rinse gently.',
            'safety_info' => 'For external use only. Store in a cool, dry place away from direct sunlight. Perform a patch test before first use.',
            'additional_details' => 'Manufactured By: Shri Shailam Ayurvedic Pharmacy, Plot No. 111, Nippani - 591237. Pack Size: 100 ml.',
            'mrp_paise' => 30000,
            'price_paise' => 24900,
            'stock' => 100,
            'low_stock_threshold' => 10,
            'images' => [
                '/assets/products/yoginee-bhringa-hair-oil-live.jpg',
                '/assets/products/yoginee-bhringa-hair-oil-botanical.webp',
                '/assets/products/yoginee-bhringa-hair-oil-main.webp',
                '/assets/products/yoginee-bhringa-hair-oil-pack.webp',
            ],
            'badge' => 'bestseller',
            'is_featured' => true,
            'is_best_seller' => true,
            'status' => 'published',
        ]);
        $bhringa->variants()->create([
            'name' => '100 ml (Comb Cap Bottle)',
            'sku' => 'YH-BHRINGA-100',
            'mrp_paise' => 30000,
            'price_paise' => 24900,
            'stock' => 100,
            'is_default' => true,
        ]);

        $announcement = Announcement::create([
            'text' => 'Rooted in Ayurveda. Crafted for your everyday.',
            'is_active' => true,
            'sort_order' => 1,
        ]);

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

        HomepageSection::insert([
            ['type' => 'categories', 'title' => 'Shop by Category', 'subtitle' => 'Explore Yoginee Ayurvedic care ranges', 'is_visible' => true, 'sort_order' => 1, 'created_at' => now(), 'updated_at' => now()],
            ['type' => 'bestSellers', 'title' => 'Best Sellers', 'subtitle' => 'Signature formulations', 'is_visible' => true, 'sort_order' => 2, 'created_at' => now(), 'updated_at' => now()],
            ['type' => 'featured', 'title' => 'Featured Formulations', 'subtitle' => 'Ayurvedic everyday essentials', 'is_visible' => true, 'sort_order' => 3, 'created_at' => now(), 'updated_at' => now()],
        ]);

        Faq::insert([
            ['question' => 'How do I use Yoginee Bhringa Hair Oil (100 ml)?', 'answer' => 'Take approx. 10 ml, massage gently into the scalp using the comb-applicator cap, leave overnight, and rinse gently.', 'sort_order' => 1, 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
            ['question' => 'Is Cash on Delivery (COD) available?', 'answer' => 'Yes, Cash on Delivery is available across serviceable Indian pin codes.', 'sort_order' => 2, 'is_active' => true, 'created_at' => now(), 'updated_at' => now()],
        ]);

        PolicyPage::insert([
            ['slug' => 'privacy-policy', 'title' => 'Privacy Policy', 'content' => 'Yoginee Healthcare collects only the customer information required to maintain your account and fulfil orders.', 'created_at' => now(), 'updated_at' => now()],
            ['slug' => 'shipping-policy', 'title' => 'Shipping Policy', 'content' => 'Orders are dispatched from Nippani within 24–48 business hours. Applicable DTDC shipping charges are calculated at checkout by delivery PIN code.', 'created_at' => now(), 'updated_at' => now()],
            ['slug' => 'refund-policy', 'title' => 'Cancellation & Refund Policy', 'content' => 'Orders may be cancelled prior to dispatch from your customer account.', 'created_at' => now(), 'updated_at' => now()],
            ['slug' => 'terms-and-conditions', 'title' => 'Terms & Conditions', 'content' => 'All Ayurvedic formulations are intended for routine personal care.', 'created_at' => now(), 'updated_at' => now()],
        ]);

        SiteSetting::create([
            'business_name' => 'Yoginee Healthcare',
            'business_email' => 'yogineehealthcare@gmail.com',
            'business_phone' => '+91 94220 00000',
            'business_address' => 'Shri Shailam Ayurvedic Pharmacy, Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani - 591237',
            'shipping_charge_paise' => 4900,
            'free_shipping_threshold_paise' => 49900,
            'cod_available' => true,
            'cod_charge_paise' => 0,
            'promo_text' => 'Authentic Yoginee Bhringa Hair Oil (100 ml)',
            'announcement_enabled' => true,
        ]);

        $this->seedBannersAndReviews();
        $this->call(ProductCertificateSeeder::class);
    }

    public function seedBannersAndReviews(): void
    {
        // 1. Seed / Upgrade Banner 1 (Full-Screen Multi-Ad Hero Carousel) with genuine Yoginee product creatives
        $legacyGenericHero = Banner::where('placement', 'banner_1')
            ->where('desktop_image', '/assets/banners/horizons-hero.png')
            ->first();

        $banner1Campaigns = [
            [
                'placement' => 'banner_1',
                'media_type' => 'image',
                'title' => "Rooted in nature.\nMade for *you.*",
                'subheading' => 'THE ART OF EVERYDAY AYURVEDA',
                'subtitle' => "Nature's wisdom. Your ritual.",
                'description' => "Discover thoughtful Ayurvedic care for your hair,\nyour wellbeing, and the moments in between.",
                'desktop_image' => '/assets/banners/live/slide1-desktop.jpg',
                'mobile_image' => '/assets/banners/live/slide1-mobile.jpg',
                'focal_point' => 'center center',
                'index_caption' => 'NATURE MEETS NURTURE',
                'button_text' => 'Discover the collection',
                'button_link' => '/shop',
                'secondary_button_text' => null,
                'secondary_button_link' => null,
                'sort_order' => 1,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
            [
                'placement' => 'banner_1',
                'media_type' => 'image',
                'title' => "Yoginee Bhringa\nHair Oil *100 ml.*",
                'subheading' => 'PRECISION 5-PRONG COMB APPLICATOR',
                'subtitle' => 'Direct-to-scalp botanical care.',
                'description' => "Formulated under Dr. Amol Magadum to nourish roots cleanly\nwithout synthetic fragrances or mineral oils.",
                'desktop_image' => '/assets/banners/live/slide2-desktop.jpg',
                'mobile_image' => '/assets/banners/live/slide2-mobile.jpg',
                'focal_point' => 'center center',
                'index_caption' => 'PURE PRODUCT SPOTLIGHT',
                'button_text' => 'Shop Bhringa Oil',
                'button_link' => '/product/yoginee-bhringa-hair-oil-100ml',
                'secondary_button_text' => null,
                'secondary_button_link' => null,
                'sort_order' => 2,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
            [
                'placement' => 'banner_1',
                'media_type' => 'image',
                'title' => "A calmer daily\nscalp *ritual.*",
                'subheading' => 'CRAFTED IN SMALL BATCHES',
                'subtitle' => 'Bhringraj, Til Oil, Amla & Brahmi.',
                'description' => "Traditional botanical care prepared carefully at\nShri Shailam Ayurvedic Pharmacy, Nippani.",
                'desktop_image' => '/assets/banners/live/slide3-desktop.png',
                'mobile_image' => '/assets/banners/live/slide3-mobile.png',
                'focal_point' => 'center center',
                'index_caption' => 'AYURVEDIC LIFESTYLE',
                'button_text' => 'Explore the collection',
                'button_link' => '/shop',
                'secondary_button_text' => null,
                'secondary_button_link' => null,
                'sort_order' => 3,
                'duration_seconds' => 3,
                'is_active' => true,
            ],
        ];

        if ($legacyGenericHero) {
            $legacyGenericHero->update($banner1Campaigns[0]);
        }

        if (Banner::where('placement', 'banner_1')->count() < 2) {
            foreach ($banner1Campaigns as $campaign) {
                if (! Banner::where('placement', 'banner_1')->where('desktop_image', $campaign['desktop_image'])->exists()) {
                    Banner::create($campaign);
                }
            }
        }

        // 2. Seed Banner 2 (Mid-Page Promotional Carousel — image-only clickable by default)
        if (Banner::where('placement', 'banner_2')->count() === 0) {
            Banner::create([
                'placement' => 'banner_2',
                'media_type' => 'image',
                'title' => '',
                'subheading' => '',
                'subtitle' => '',
                'description' => '',
                'desktop_image' => '/assets/banners/live/promo1-desktop.jpg',
                'mobile_image' => '/assets/banners/live/promo1-mobile.jpg',
                'button_text' => '',
                'button_link' => '/product/yoginee-bhringa-hair-oil-100ml',
                'secondary_button_text' => null,
                'secondary_button_link' => null,
                'sort_order' => 1,
                'duration_seconds' => 3,
                'is_active' => true,
            ]);
        }

        // 3. Seed Sample Approved Reviews
        if (Review::count() === 0) {
            $product = Product::where('slug', 'yoginee-bhringa-hair-oil-100ml')->first();
            $productId = $product?->id;

            $r1 = Review::create([
                'product_id' => $productId,
                'display_name' => 'Priya Patil',
                'rating' => 5,
                'title' => 'The comb cap makes scalp application so easy',
                'body' => 'I love the 5-prong applicator. It dispenses just the right amount of oil directly onto the scalp roots without getting my hands oily. The herbal fragrance is subtle and natural, definitely not synthetic.',
                'status' => 'approved',
                'is_featured' => true,
                'is_pinned' => true,
                'sort_order' => 1,
                'moderated_at' => now(),
            ]);
            ReviewMedia::create([
                'review_id' => $r1->id,
                'media_type' => 'image',
                'file_path' => '/assets/products/yoginee-bhringa-hair-oil-main.webp',
                'thumbnail_path' => '/assets/products/yoginee-bhringa-hair-oil-main.webp',
                'caption' => '100 ml bottle with comb cap',
            ]);

            $r2 = Review::create([
                'product_id' => $productId,
                'display_name' => 'Rajesh Kulkarni',
                'rating' => 5,
                'title' => 'Noticeably reduced shedding within 3 weeks',
                'body' => 'I have been using it twice weekly as an overnight treatment. The oil is light enough to wash off cleanly with a mild cleanser in the morning. Great formulation from Shri Shailam Pharmacy.',
                'status' => 'approved',
                'is_featured' => true,
                'is_pinned' => false,
                'sort_order' => 2,
                'moderated_at' => now(),
            ]);
            ReviewMedia::create([
                'review_id' => $r2->id,
                'media_type' => 'image',
                'file_path' => '/assets/products/yoginee-bhringa-hair-oil-pack.webp',
                'thumbnail_path' => '/assets/products/yoginee-bhringa-hair-oil-pack.webp',
                'caption' => 'Package arrival',
            ]);

            Review::create([
                'product_id' => $productId,
                'display_name' => 'Sunita Deshmukh',
                'rating' => 5,
                'title' => 'Authentic Ayurvedic hair oil, very pleased',
                'body' => 'High quality Ayurvedic oil that genuinely cools the scalp. My hair feels much softer and has a healthy natural shine. Very happy to support authentic local Ayurvedic medicine from Nippani.',
                'status' => 'approved',
                'is_featured' => true,
                'is_pinned' => false,
                'sort_order' => 3,
                'moderated_at' => now(),
            ]);
        }

        // 4. Seed Default Administrator if none exists
        if (AdminUser::count() === 0) {
            AdminUser::create([
                'name' => 'Store Administrator',
                'username' => 'admin',
                'email' => 'admin@yogineehealthcare.com',
                'password' => Hash::make('Admin@123456'),
                'role' => 'superadmin',
                'is_active' => true,
            ]);
        }

        // Provision the configured Google Administrator account on initial production boot (non-test)
        if (! app()->runningUnitTests()) {
            $adminGoogleEmail = strtolower(trim((string) config('services.google.admin_email', '')));
            if ($adminGoogleEmail !== '' && ! AdminUser::whereRaw('LOWER(email) = ?', [$adminGoogleEmail])->exists()) {
                $googleAdmin = new AdminUser([
                    'name' => 'Yoginee Healthcare Admin',
                    'username' => 'yogineehealthcare',
                    'email' => $adminGoogleEmail,
                    'password' => Hash::make(bin2hex(random_bytes(16))),
                ]);
                $googleAdmin->role = 'superadmin';
                $googleAdmin->is_active = true;
                $googleAdmin->save();
            }
        }
    }
}
