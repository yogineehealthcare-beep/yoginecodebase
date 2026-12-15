<?php

namespace App\Services;

use App\Models\Banner;
use App\Models\Product;
use App\Models\SiteSetting;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class SeoMetadataService
{
    public const ORIGIN = 'https://yogineehealthcare.com';

    public const OFFICIAL_URL = 'https://yogineehealthcare.com/';

    public const SITE_NAME = 'Yoginee Healthcare';

    public const DEFAULT_LOGO_PATH = '/assets/branding/shri-shailam-logo.png';

    public const DEFAULT_BRAND_LOGO_PATH = '/assets/branding/yoginee-english-logo.png';

    public const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/yoginee_bhringa_hair_oil/';

    public function renderSpaWithSeo(Request $request, string $spaPath): Response
    {
        $html = (string) file_get_contents($spaPath);
        $meta = $this->resolveMetadataForPath('/'.ltrim($request->path(), '/'));

        $injected = $this->applyToHtml($html, $meta);

        return response($injected, 200, [
            'Content-Type' => 'text/html; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            'Pragma' => 'no-cache',
            'Expires' => '0',
        ]);
    }

    /**
     * @return array{
     *   title: string,
     *   description: string,
     *   canonical: string,
     *   ogType: string,
     *   ogImage: string,
     *   noindex: bool,
     *   graph: array<int, array<string, mixed>>
     * }
     */
    public function resolveMetadataForPath(string $path): array
    {
        $normalized = $path === '' ? '/' : $path;
        if ($normalized !== '/') {
            $normalized = rtrim($normalized, '/');
        }

        $settings = null;
        try {
            $settings = SiteSetting::first();
        } catch (\Throwable) {
            $settings = null;
        }

        [$orgNode, $brandNode] = $this->buildOrganizationAndBrandNodes($settings);
        $websiteNode = $this->buildWebSiteNode();

        $noindexPrefixes = ['/admin', '/login', '/signup', '/register', '/cart', '/checkout', '/account', '/wishlist'];
        foreach ($noindexPrefixes as $prefix) {
            if ($normalized === $prefix || str_starts_with($normalized, $prefix.'/')) {
                return [
                    'title' => 'Yoginee Healthcare',
                    'description' => 'Official online storefront of Yoginee Healthcare.',
                    'canonical' => self::ORIGIN.$normalized,
                    'ogType' => 'website',
                    'ogImage' => $this->toAbsoluteUrl(self::DEFAULT_LOGO_PATH),
                    'noindex' => true,
                    'graph' => [$orgNode, $brandNode],
                ];
            }
        }

        if ($normalized === '/') {
            $featuredProduct = $this->safeQueryFirstPublishedProduct();
            $graph = [$orgNode, $brandNode, $websiteNode];
            $ogImage = $this->toAbsoluteUrl(self::DEFAULT_LOGO_PATH);

            if ($featuredProduct) {
                $pArr = $featuredProduct->toApiArray();
                $ogImage = $this->toAbsoluteUrl($pArr['desktopCardImage'] ?: ($pArr['images'][0] ?? self::DEFAULT_LOGO_PATH));
                $productNode = $this->buildProductNode($pArr);
                $graph[] = $productNode;
                $graph[] = [
                    '@type' => 'CollectionPage',
                    '@id' => self::ORIGIN.'/#webpage',
                    'url' => self::OFFICIAL_URL,
                    'name' => self::SITE_NAME,
                    'isPartOf' => ['@id' => self::ORIGIN.'/#website'],
                    'about' => ['@id' => self::ORIGIN.'/#organization'],
                    'mainEntity' => ['@id' => self::ORIGIN.'/product/'.$pArr['slug'].'#product'],
                ];
            }

            return [
                'title' => 'Yoginee Healthcare — Official Ayurvedic Haircare & Yoginee Bhringa Hair Oil',
                'description' => 'Official online store of Yoginee Healthcare. Explore Yoginee Bhringa Hair Oil by Shri Shailam Ayurvedic Pharmacy — rooted in Ayurveda and crafted for everyday haircare.',
                'canonical' => self::OFFICIAL_URL,
                'ogType' => 'website',
                'ogImage' => $ogImage,
                'noindex' => false,
                'graph' => $graph,
            ];
        }

        if ($normalized === '/shop' || $normalized === '/products') {
            $products = $this->safeQueryPublishedProducts();
            $listItems = [];
            foreach ($products as $idx => $pArr) {
                $listItems[] = [
                    '@type' => 'ListItem',
                    'position' => $idx + 1,
                    'url' => self::ORIGIN.'/product/'.$pArr['slug'],
                    'item' => $this->buildProductNode($pArr),
                ];
            }
            $firstImg = $products[0]['desktopCardImage'] ?? ($products[0]['images'][0] ?? self::DEFAULT_LOGO_PATH);

            return [
                'title' => 'Shop Yoginee Bhringa Hair Oil & Ayurvedic Formulations | Yoginee Healthcare',
                'description' => 'Browse official Ayurvedic haircare products from Yoginee Healthcare, including Yoginee Bhringa Hair Oil by Shri Shailam Ayurvedic Pharmacy.',
                'canonical' => self::ORIGIN.'/shop',
                'ogType' => 'website',
                'ogImage' => $this->toAbsoluteUrl($firstImg),
                'noindex' => false,
                'graph' => [
                    $orgNode,
                    $brandNode,
                    $this->buildBreadcrumbNode([
                        ['name' => 'Home', 'url' => self::OFFICIAL_URL],
                        ['name' => 'Shop', 'url' => self::ORIGIN.'/shop'],
                    ]),
                    [
                        '@type' => 'CollectionPage',
                        'url' => self::ORIGIN.'/shop',
                        'name' => 'All Products — Yoginee Healthcare',
                        'isPartOf' => ['@id' => self::ORIGIN.'/#website'],
                        'mainEntity' => [
                            '@type' => 'ItemList',
                            'itemListElement' => $listItems,
                        ],
                    ],
                ],
            ];
        }

        if (preg_match('#^/products?/([A-Za-z0-9\-_]+)$#', $normalized, $matches)) {
            $slug = $matches[1];
            $product = $this->safeQueryProductBySlug($slug);
            if ($product) {
                $pArr = $product->toApiArray();
                $canonical = self::ORIGIN.'/product/'.$pArr['slug'];
                $ogImage = $this->toAbsoluteUrl(($pArr['images'][0] ?? null) ?: ($pArr['desktopCardImage'] ?? self::DEFAULT_LOGO_PATH));
                $desc = trim((string) ($pArr['shortDescription'] ?: $pArr['description'])) ?: 'Authentic Ayurvedic formulation from Yoginee Healthcare.';

                return [
                    'title' => $pArr['name'].' | Yoginee Healthcare',
                    'description' => mb_substr($desc, 0, 260),
                    'canonical' => $canonical,
                    'ogType' => 'product',
                    'ogImage' => $ogImage,
                    'noindex' => false,
                    'graph' => [
                        $orgNode,
                        $brandNode,
                        $this->buildBreadcrumbNode([
                            ['name' => 'Home', 'url' => self::OFFICIAL_URL],
                            ['name' => 'All Products', 'url' => self::ORIGIN.'/shop'],
                            ['name' => $pArr['name'], 'url' => $canonical],
                        ]),
                        $this->buildProductNode($pArr, $canonical),
                    ],
                ];
            }
        }

        if ($normalized === '/about') {
            return [
                'title' => 'About Yoginee Healthcare & Shri Shailam Ayurvedic Pharmacy',
                'description' => 'Learn about Yoginee Healthcare and Shri Shailam Ayurvedic Pharmacy, makers of Yoginee Bhringa Hair Oil crafted with traditional Ayurvedic herbs.',
                'canonical' => self::ORIGIN.'/about',
                'ogType' => 'website',
                'ogImage' => $this->toAbsoluteUrl('/assets/branding/shri-shailam-pharmacy-emblem.png'),
                'noindex' => false,
                'graph' => [
                    $orgNode,
                    $brandNode,
                    $this->buildBreadcrumbNode([
                        ['name' => 'Home', 'url' => self::OFFICIAL_URL],
                        ['name' => 'About', 'url' => self::ORIGIN.'/about'],
                    ]),
                    [
                        '@type' => 'AboutPage',
                        'url' => self::ORIGIN.'/about',
                        'name' => 'About Yoginee Healthcare',
                        'isPartOf' => ['@id' => self::ORIGIN.'/#website'],
                        'mainEntity' => ['@id' => self::ORIGIN.'/#organization'],
                    ],
                ],
            ];
        }

        if ($normalized === '/contact') {
            return [
                'title' => 'Contact Yoginee Healthcare — Kolhapur Office & Nippani Pharmacy',
                'description' => 'Contact Yoginee Healthcare at our Kolhapur office or Shri Shailam Ayurvedic Pharmacy in Nippani, and connect via our official social channels.',
                'canonical' => self::ORIGIN.'/contact',
                'ogType' => 'website',
                'ogImage' => $this->toAbsoluteUrl(self::DEFAULT_LOGO_PATH),
                'noindex' => false,
                'graph' => [
                    $orgNode,
                    $brandNode,
                    $this->buildBreadcrumbNode([
                        ['name' => 'Home', 'url' => self::OFFICIAL_URL],
                        ['name' => 'Contact Us', 'url' => self::ORIGIN.'/contact'],
                    ]),
                    [
                        '@type' => 'ContactPage',
                        'url' => self::ORIGIN.'/contact',
                        'name' => 'Contact Yoginee Healthcare',
                        'isPartOf' => ['@id' => self::ORIGIN.'/#website'],
                        'mainEntity' => ['@id' => self::ORIGIN.'/#organization'],
                    ],
                ],
            ];
        }

        return [
            'title' => self::SITE_NAME.' — Official Ayurvedic Haircare Store',
            'description' => 'Official online storefront of Yoginee Healthcare.',
            'canonical' => self::ORIGIN.$normalized,
            'ogType' => 'website',
            'ogImage' => $this->toAbsoluteUrl(self::DEFAULT_LOGO_PATH),
            'noindex' => false,
            'graph' => [$orgNode, $brandNode],
        ];
    }

    /**
     * @return array{0: array<string, mixed>, 1: array<string, mixed>}
     */
    private function buildOrganizationAndBrandNodes(?SiteSetting $settings): array
    {
        $cms = is_array($settings?->cms_config) ? $settings->cms_config : [];
        $addr = is_array($cms['businessAddresses'] ?? null) ? $cms['businessAddresses'] : [];
        $channels = is_array($cms['contactChannels'] ?? null) ? $cms['contactChannels'] : [];

        $businessName = trim((string) ($settings?->business_name ?: self::SITE_NAME));
        $email = trim((string) ($settings?->business_email ?: 'yogineehealthcare@gmail.com'));
        $phone = trim((string) ($settings?->business_phone ?: '+91 92701 45446'));
        $logoPath = Banner::resolveMediaUrl($settings?->logo_url) ?: self::DEFAULT_LOGO_PATH;
        $logoUrl = $this->toAbsoluteUrl($logoPath);
        $brandLogoUrl = $this->toAbsoluteUrl(self::DEFAULT_BRAND_LOGO_PATH);

        $sameAs = [];
        $ig = is_array($channels['instagram'] ?? null) ? $channels['instagram'] : [];
        if (($ig['enabled'] ?? true) !== false) {
            $rawIg = trim((string) ($ig['url'] ?? '')) ?: self::DEFAULT_INSTAGRAM_URL;
            $sameAs[] = $this->normalizeInstagramUrl($rawIg);
        }
        $yt = is_array($channels['youtube'] ?? null) ? $channels['youtube'] : [];
        if (! empty($yt['enabled']) && ! empty(trim((string) ($yt['url'] ?? '')))) {
            $sameAs[] = trim((string) $yt['url']);
        }
        $sameAs = array_values(array_unique(array_filter($sameAs)));

        $officeStreet = trim((string) ($addr['officeAddress'] ?? ''))
            ?: 'Unit 304, Third Floor, Indu Dreams Building, Castle Hotel Road, Above Arrow Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.';
        $pharmacyStreet = trim((string) ($addr['pharmacyAddress'] ?? ''))
            ?: 'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani - 591237, Karnataka, India.';

        $logoObj = [
            '@type' => 'ImageObject',
            'url' => $logoUrl,
        ];
        if (str_ends_with($logoUrl, 'shri-shailam-logo.png')) {
            $logoObj['width'] = 512;
            $logoObj['height'] = 512;
        }

        $org = [
            '@type' => ['Organization', 'OnlineStore'],
            '@id' => self::ORIGIN.'/#organization',
            'name' => $businessName,
            'alternateName' => 'Yoginee',
            'url' => self::OFFICIAL_URL,
            'logo' => $logoObj,
            'image' => $brandLogoUrl,
            'email' => $email,
            'telephone' => $phone,
            'address' => [
                [
                    '@type' => 'PostalAddress',
                    'name' => $businessName.' Office',
                    'streetAddress' => $officeStreet,
                    'addressLocality' => 'Kolhapur',
                    'addressRegion' => 'Maharashtra',
                    'addressCountry' => 'IN',
                ],
                [
                    '@type' => 'PostalAddress',
                    'name' => trim((string) ($addr['pharmacyName'] ?? '')) ?: 'M/s. Shri Shailam Ayurvedic Pharmacy',
                    'streetAddress' => $pharmacyStreet,
                    'addressLocality' => 'Nippani',
                    'postalCode' => '591237',
                    'addressRegion' => 'Karnataka',
                    'addressCountry' => 'IN',
                ],
            ],
            'contactPoint' => [
                '@type' => 'ContactPoint',
                'contactType' => 'customer support',
                'email' => $email,
                'telephone' => $phone,
                'areaServed' => 'IN',
                'availableLanguage' => ['en', 'hi', 'mr'],
            ],
            'brand' => ['@id' => self::ORIGIN.'/#brand'],
        ];
        if ($sameAs !== []) {
            $org['sameAs'] = $sameAs;
        }

        $brand = [
            '@type' => 'Brand',
            '@id' => self::ORIGIN.'/#brand',
            'name' => $businessName,
            'alternateName' => 'Yoginee',
            'url' => self::OFFICIAL_URL,
            'logo' => $brandLogoUrl,
        ];

        return [$org, $brand];
    }

    private function buildWebSiteNode(): array
    {
        return [
            '@type' => 'WebSite',
            '@id' => self::ORIGIN.'/#website',
            'name' => self::SITE_NAME,
            'alternateName' => 'Yoginee',
            'url' => self::OFFICIAL_URL,
            'publisher' => ['@id' => self::ORIGIN.'/#organization'],
            'potentialAction' => [
                '@type' => 'SearchAction',
                'target' => self::ORIGIN.'/search?q={search_term_string}',
                'query-input' => 'required name=search_term_string',
            ],
        ];
    }

    private function buildBreadcrumbNode(array $items): array
    {
        $elements = [];
        foreach (array_values($items) as $idx => $item) {
            $elements[] = [
                '@type' => 'ListItem',
                'position' => $idx + 1,
                'name' => $item['name'],
                'item' => $item['url'],
            ];
        }

        return [
            '@type' => 'BreadcrumbList',
            'itemListElement' => $elements,
        ];
    }

    private function buildProductNode(array $pArr, ?string $canonical = null): array
    {
        $canonicalUrl = $canonical ?: self::ORIGIN.'/product/'.$pArr['slug'];
        $rawImgs = array_values(array_unique(array_filter(array_merge(
            (array) ($pArr['images'] ?? []),
            [$pArr['desktopCardImage'] ?? ''],
        ))));
        $absImgs = array_map(fn ($u) => $this->toAbsoluteUrl((string) $u), $rawImgs);
        if ($absImgs === []) {
            $absImgs = [$this->toAbsoluteUrl(self::DEFAULT_LOGO_PATH)];
        }

        $pricePaise = (int) ($pArr['pricePaise'] ?? 0);
        $stock = (int) ($pArr['stock'] ?? 0);

        $node = [
            '@type' => 'Product',
            '@id' => $canonicalUrl.'#product',
            'name' => $pArr['name'],
            'description' => trim((string) ($pArr['shortDescription'] ?: $pArr['description'])),
            'sku' => $pArr['sku'],
            'url' => $canonicalUrl,
            'image' => $absImgs,
            'brand' => [
                '@type' => 'Brand',
                '@id' => self::ORIGIN.'/#brand',
                'name' => self::SITE_NAME,
            ],
            'offers' => [
                '@type' => 'Offer',
                'url' => $canonicalUrl,
                'priceCurrency' => 'INR',
                'price' => number_format(max(0, $pricePaise) / 100, 2, '.', ''),
                'availability' => $stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                'itemCondition' => 'https://schema.org/NewCondition',
                'seller' => ['@id' => self::ORIGIN.'/#organization'],
            ],
        ];

        $additional = strtolower((string) ($pArr['additionalDetails'] ?? ''));
        if (str_contains($additional, 'shri shailam')) {
            $node['manufacturer'] = [
                '@type' => 'Organization',
                'name' => 'Shri Shailam Ayurvedic Pharmacy',
                'address' => [
                    '@type' => 'PostalAddress',
                    'streetAddress' => 'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd.',
                    'addressLocality' => 'Nippani',
                    'postalCode' => '591237',
                    'addressRegion' => 'Karnataka',
                    'addressCountry' => 'IN',
                ],
            ];
        }

        $reviewCount = (int) ($pArr['reviewCount'] ?? 0);
        $avgRating = (float) ($pArr['averageRating'] ?? 0);
        if ($reviewCount > 0 && $avgRating > 0) {
            $node['aggregateRating'] = [
                '@type' => 'AggregateRating',
                'ratingValue' => round($avgRating, 1),
                'reviewCount' => $reviewCount,
            ];
        }

        return $node;
    }

    private function toAbsoluteUrl(?string $pathOrUrl): string
    {
        $raw = trim((string) ($pathOrUrl ?? ''));
        if ($raw === '') {
            return self::ORIGIN.self::DEFAULT_LOGO_PATH;
        }
        if (preg_match('#^https?://#i', $raw)) {
            return $raw;
        }

        return self::ORIGIN.(str_starts_with($raw, '/') ? $raw : '/'.$raw);
    }

    private function normalizeInstagramUrl(string $rawUrl): string
    {
        $parts = parse_url($rawUrl);
        if (is_array($parts) && ! empty($parts['host']) && str_contains($parts['host'], 'instagram.com')) {
            $path = rtrim((string) ($parts['path'] ?? ''), '/');
            if ($path !== '' && $path !== '/') {
                return 'https://www.instagram.com'.$path.'/';
            }
        }

        return $rawUrl;
    }

    private function safeQueryFirstPublishedProduct(): ?Product
    {
        try {
            return Product::with('variants')
                ->where('status', 'published')
                ->orderByDesc('is_featured')
                ->orderBy('id')
                ->first();
        } catch (\Throwable) {
            return null;
        }
    }

    /** @return array<int, array<string, mixed>> */
    private function safeQueryPublishedProducts(): array
    {
        try {
            return Product::with('variants')
                ->where('status', 'published')
                ->orderBy('id')
                ->get()
                ->map(fn (Product $p) => $p->toApiArray())
                ->values()
                ->all();
        } catch (\Throwable) {
            return [];
        }
    }

    private function safeQueryProductBySlug(string $slug): ?Product
    {
        try {
            return Product::with('variants')
                ->where('slug', $slug)
                ->where('status', 'published')
                ->first();
        } catch (\Throwable) {
            return null;
        }
    }

    private function applyToHtml(string $html, array $meta): string
    {
        $esc = fn (string $v): string => htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

        $titleTag = '<title>'.$esc($meta['title']).'</title>';
        if (preg_match('#<title>.*?</title>#is', $html)) {
            $html = (string) preg_replace('#<title>.*?</title>#is', $titleTag, $html, 1);
        }

        $headBlock = implode("\n    ", array_filter([
            '<meta name="description" content="'.$esc($meta['description']).'" />',
            '<link rel="canonical" href="'.$esc($meta['canonical']).'" />',
            $meta['noindex'] ? '<meta name="robots" content="noindex, nofollow" />' : null,
            '<meta property="og:locale" content="en_IN" />',
            '<meta property="og:type" content="'.$esc($meta['ogType']).'" />',
            '<meta property="og:site_name" content="'.$esc(self::SITE_NAME).'" />',
            '<meta property="og:title" content="'.$esc($meta['title']).'" />',
            '<meta property="og:description" content="'.$esc($meta['description']).'" />',
            '<meta property="og:url" content="'.$esc($meta['canonical']).'" />',
            '<meta property="og:image" content="'.$esc($meta['ogImage']).'" />',
            '<meta name="twitter:card" content="summary_large_image" />',
            '<meta name="twitter:title" content="'.$esc($meta['title']).'" />',
            '<meta name="twitter:description" content="'.$esc($meta['description']).'" />',
            '<meta name="twitter:image" content="'.$esc($meta['ogImage']).'" />',
            '<script id="yh-structured-data" type="application/ld+json">'.json_encode([
                '@context' => 'https://schema.org',
                '@graph' => $meta['graph'],
            ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT).'</script>',
        ]));

        // Strip any pre-existing SEO/OG/JSON-LD tags from static spa.html before injecting route-accurate block
        $patterns = [
            '#<meta\s+name="description"[^>]*>#is',
            '#<meta\s+name="robots"[^>]*>#is',
            '#<link\s+rel="canonical"[^>]*>#is',
            '#<meta\s+property="og:[^"]+"[^>]*>#is',
            '#<meta\s+name="twitter:[^"]+"[^>]*>#is',
            '#<script[^>]*id="yh-structured-data"[^>]*>.*?</script>#is',
        ];
        foreach ($patterns as $pat) {
            $html = (string) preg_replace($pat, '', $html);
        }

        return (string) preg_replace('#</head>#i', "    {$headBlock}\n  </head>", $html, 1);
    }
}

