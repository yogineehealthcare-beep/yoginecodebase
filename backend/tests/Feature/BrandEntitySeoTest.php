<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\SiteSetting;
use App\Services\SeoMetadataService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BrandEntitySeoTest extends TestCase
{
    use RefreshDatabase;

    private function seedStoreData(): Product
    {
        SiteSetting::create([
            'business_name' => 'Yoginee Healthcare',
            'business_email' => 'yogineehealthcare@gmail.com',
            'business_phone' => '+91 92701 45446',
            'business_address' => 'Shri Shailam Ayurvedic Pharmacy, Plot No. 111, Nippani - 591237, Karnataka',
            'cms_config' => [
                'contactChannels' => [
                    'instagram' => [
                        'url' => 'https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=abc',
                        'enabled' => true,
                    ],
                    'youtube' => [
                        'url' => '',
                        'enabled' => false,
                    ],
                ],
            ],
        ]);

        $cat = Category::create([
            'name' => 'Hair Care',
            'slug' => 'hair-care',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        return Product::create([
            'category_id' => $cat->id,
            'name' => 'Yoginee Bhringa Hair Oil (100 ml)',
            'slug' => 'yoginee-bhringa-hair-oil-100ml',
            'sku' => 'YH-BHRINGA-100',
            'short_description' => 'Ayurvedic proprietary hair oil by Shri Shailam Ayurvedic Pharmacy.',
            'description' => 'Original 100 ml bottle with comb-applicator cap.',
            'additional_details' => 'Manufactured By: Shri Shailam Ayurvedic Pharmacy, Plot No. 111, Nippani - 591237.',
            'mrp_paise' => 29900,
            'price_paise' => 24900,
            'stock' => 91,
            'images' => ['/storage/uploads/ykSs85uAzNlQI1gg75tO2nkmth1l4Kmmzzdd5Xyf.jpg'],
            'status' => 'published',
            'is_featured' => true,
        ]);
    }

    public function test_homepage_and_product_seo_metadata_resolve_verifiable_entities_without_fabricated_claims(): void
    {
        $this->seedStoreData();

        /** @var SeoMetadataService $seo */
        $seo = app(SeoMetadataService::class);

        $home = $seo->resolveMetadataForPath('/');
        $this->assertSame('https://yogineehealthcare.com/', $home['canonical']);
        $this->assertFalse($home['noindex']);

        $types = array_map(fn ($n) => is_array($n['@type']) ? implode(',', $n['@type']) : $n['@type'], $home['graph']);
        $this->assertContains('Organization,OnlineStore', $types);
        $this->assertContains('Brand', $types);
        $this->assertContains('WebSite', $types);
        $this->assertContains('Product', $types);

        $org = collect($home['graph'])->first(fn ($n) => $n['@type'] === ['Organization', 'OnlineStore']);
        $this->assertSame('Yoginee Healthcare', $org['name']);
        $this->assertSame('https://yogineehealthcare.com/', $org['url']);
        $this->assertSame(['https://www.instagram.com/yoginee_bhringa_hair_oil/'], $org['sameAs']);
        $this->assertSame('https://yogineehealthcare.com/assets/branding/shri-shailam-logo.png', $org['logo']['url']);

        $website = collect($home['graph'])->first(fn ($n) => $n['@type'] === 'WebSite');
        $this->assertSame('Yoginee Healthcare', $website['name']);
        $this->assertSame('https://yogineehealthcare.com/#organization', $website['publisher']['@id']);

        $productMeta = $seo->resolveMetadataForPath('/product/yoginee-bhringa-hair-oil-100ml');
        $this->assertSame('https://yogineehealthcare.com/product/yoginee-bhringa-hair-oil-100ml', $productMeta['canonical']);
        $this->assertSame('product', $productMeta['ogType']);

        $productNode = collect($productMeta['graph'])->first(fn ($n) => $n['@type'] === 'Product');
        $this->assertSame('Yoginee Bhringa Hair Oil (100 ml)', $productNode['name']);
        $this->assertSame('YH-BHRINGA-100', $productNode['sku']);
        $this->assertSame('249.00', $productNode['offers']['price']);
        $this->assertSame('INR', $productNode['offers']['priceCurrency']);
        $this->assertSame('https://yogineehealthcare.com/#brand', $productNode['brand']['@id']);
        $this->assertArrayNotHasKey('aggregateRating', $productNode);

        // Canonical consistency: /products/slug alias must emit canonical /product/slug
        $aliasMeta = $seo->resolveMetadataForPath('/products/yoginee-bhringa-hair-oil-100ml');
        $this->assertSame('https://yogineehealthcare.com/product/yoginee-bhringa-hair-oil-100ml', $aliasMeta['canonical']);

        // Private routes must emit noindex
        $checkoutMeta = $seo->resolveMetadataForPath('/checkout');
        $this->assertTrue($checkoutMeta['noindex']);
    }

    public function test_spa_html_injection_embeds_valid_json_ld_and_og_tags_for_crawlers(): void
    {
        $this->seedStoreData();
        /** @var SeoMetadataService $seo */
        $seo = app(SeoMetadataService::class);

        $tmpSpa = tempnam(sys_get_temp_dir(), 'spa_');
        file_put_contents($tmpSpa, '<!doctype html><html><head><title>Old</title><meta name="description" content="old" /></head><body><div id="root"></div></body></html>');

        try {
            $req = \Illuminate\Http\Request::create('https://yogineehealthcare.com/product/yoginee-bhringa-hair-oil-100ml', 'GET');
            $res = $seo->renderSpaWithSeo($req, $tmpSpa);
            $html = (string) $res->getContent();

            $this->assertStringContainsString('<title>Yoginee Bhringa Hair Oil (100 ml) | Yoginee Healthcare</title>', $html);
            $this->assertStringContainsString('<link rel="canonical" href="https://yogineehealthcare.com/product/yoginee-bhringa-hair-oil-100ml" />', $html);
            $this->assertStringContainsString('<meta property="og:site_name" content="Yoginee Healthcare" />', $html);
            $this->assertStringContainsString('<script id="yh-structured-data" type="application/ld+json">', $html);

            preg_match('#<script id="yh-structured-data" type="application/ld\+json">(.*?)</script>#s', $html, $m);
            $decoded = json_decode($m[1] ?? '', true);
            $this->assertIsArray($decoded);
            $this->assertSame('https://schema.org', $decoded['@context']);
        } finally {
            @unlink($tmpSpa);
        }
    }
}

