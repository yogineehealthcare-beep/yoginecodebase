<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\Banner;
use App\Models\BotanicalIngredient;
use App\Models\Category;
use App\Models\Certificate;
use App\Models\Coupon;
use App\Models\DoctorProfile;
use App\Models\Faq;
use App\Models\HomepageSection;
use App\Models\PolicyPage;
use App\Models\Product;
use App\Models\SiteSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StorefrontController extends Controller
{
    public function products(Request $request): JsonResponse
    {
        $query = Product::with('variants')->where('status', 'published');

        // Never display demo placeholder items on public customer storefront
        $query->where('name', 'not like', '%[Demo Placeholder]%');

        $categoryId = $request->query('categoryId') ?? $request->query('category_id');
        if ($categoryId) {
            if (is_numeric($categoryId)) {
                $query->where('category_id', (int) $categoryId);
            } else {
                $cat = Category::where('slug', (string) $categoryId)->first();
                if ($cat) {
                    $query->where('category_id', $cat->id);
                }
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('short_description', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if ($min = $request->query('minPrice') ?? $request->query('min_price')) {
            $query->where('price_paise', '>=', (int) $min);
        }
        if ($max = $request->query('maxPrice') ?? $request->query('max_price')) {
            $query->where('price_paise', '<=', (int) $max);
        }
        if ($request->boolean('inStock') || $request->boolean('in_stock')) {
            $query->where('stock', '>', 0);
        }
        if ($request->boolean('hasDiscount') || $request->boolean('has_discount')) {
            $query->whereColumn('mrp_paise', '>', 'price_paise');
        }
        if ($request->boolean('featured')) {
            $query->where('is_featured', true);
        }

        match ($request->query('sort')) {
            'price_asc' => $query->orderBy('price_paise'),
            'price_desc' => $query->orderByDesc('price_paise'),
            'popular' => $query->orderByDesc('is_best_seller')->orderBy('id'),
            default => $query->orderByDesc('is_featured')->orderBy('id'),
        };

        $perPage = max(1, min(100, (int) ($request->query('perPage') ?? $request->query('per_page') ?? 12)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'data' => collect($paginated->items())->map(fn (Product $p) => $p->toApiArray())->values(),
            'meta' => [
                'currentPage' => $paginated->currentPage(),
                'lastPage' => $paginated->lastPage(),
                'perPage' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function productBySlug(string $slug): JsonResponse
    {
        $product = Product::with('variants')
            ->where('status', 'published')
            ->where('name', 'not like', '%[Demo Placeholder]%')
            ->where(function ($q) use ($slug): void {
                $q->where('slug', $slug);
                if (is_numeric($slug)) {
                    $q->orWhere('id', (int) $slug);
                }
            })
            ->first();

        if (! $product) {
            return response()->json(['message' => 'Product not found.'], 404);
        }

        return response()->json(['data' => $product->toApiArray()]);
    }

    public function relatedProducts(int $id): JsonResponse
    {
        $product = Product::find($id);
        if (! $product) {
            return response()->json(['data' => []]);
        }

        $items = Product::with('variants')
            ->where('status', 'published')
            ->where('name', 'not like', '%[Demo Placeholder]%')
            ->where('id', '!=', $id)
            ->where('category_id', $product->category_id)
            ->limit(4)
            ->get();

        return response()->json([
            'data' => $items->map(fn (Product $p) => $p->toApiArray())->values(),
        ]);
    }

    public function categories(): JsonResponse
    {
        $categories = Category::where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $categories->map(fn (Category $c) => $c->toApiArray())->values(),
        ]);
    }

    public function categoryBySlug(string $slug): JsonResponse
    {
        $category = Category::where('slug', $slug)->where('is_active', true)->first();
        if (! $category) {
            return response()->json(['message' => 'Category not found.'], 404);
        }

        return response()->json(['data' => $category->toApiArray()]);
    }

    public function banners(Request $request): JsonResponse
    {
        $query = Banner::active()->orderBy('sort_order')->orderBy('id');

        if ($placement = $request->query('placement')) {
            $query->where('placement', $placement);
        }

        $banners = $query->get();

        return response()->json([
            'data' => $banners->map(fn (Banner $b) => $b->toApiArray())->values(),
        ]);
    }

    public function homepageContent(): JsonResponse
    {
        return response()->json([
            'data' => [
                'announcements' => Announcement::where('is_active', true)
                    ->orderBy('sort_order')
                    ->get()
                    ->map(fn (Announcement $a) => $a->toApiArray())
                    ->values(),
                'sections' => HomepageSection::orderBy('sort_order')
                    ->get()
                    ->map(fn (HomepageSection $s) => $s->toApiArray())
                    ->values(),
                'faqs' => Faq::where('is_active', true)
                    ->orderBy('sort_order')
                    ->get()
                    ->map(fn (Faq $f) => $f->toApiArray())
                    ->values(),
            ],
        ]);
    }

    public function policies(): JsonResponse
    {
        return response()->json([
            'data' => PolicyPage::orderBy('id')->get()->map(fn (PolicyPage $p) => $p->toApiArray())->values(),
        ]);
    }

    public function policy(string $slug): JsonResponse
    {
        $policy = PolicyPage::where('slug', $slug)->first();
        if (! $policy) {
            return response()->json(['message' => 'Policy page not found.'], 404);
        }

        return response()->json(['data' => $policy->toApiArray()]);
    }

    public function brandContent(): JsonResponse
    {
        $settings = SiteSetting::first();

        $defaultBrand = [
            'aboutTitle' => 'The Art of Everyday Ayurveda',
            'aboutSubtitle' => 'Manufactured with purity by Shri Shailam Ayurvedic Pharmacy, Nippani',
            'aboutBody' => 'Rooted in classical Ayurvedic principles and formulated under the guidance of Dr. Amol Magadum, Yoginee Healthcare bridges timeless botanical wisdom with modern daily rituals. Our signature Yoginee Bhringa Hair Oil (100 ml) features an innovative 5-prong comb applicator cap designed to deliver nourishing herbal extracts directly to hair follicles without grease or fuss.',
            'pharmacyInfo' => [
                'name' => 'Shri Shailam Ayurvedic Pharmacy',
                'location' => 'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani - 591237',
                'formulation' => 'Ayurvedic Proprietary Medicine developed by Dr. Amol Magadum',
            ],
            'ingredients' => [
                [
                    'name' => 'Bhringraj',
                    'botanical' => 'Eclipta Alba',
                    'role' => 'King of Hair (Keshraj)',
                    'description' => 'Classical herb celebrated for stimulating micro-circulation at the follicles, curbing excessive shedding, and maintaining rich natural hair pigment.',
                ],
                [
                    'name' => 'Til Oil',
                    'botanical' => 'Sesamum Indicum',
                    'role' => 'Penetrative Base Oil',
                    'description' => 'Cold-pressed sesame oil deeply conditions the scalp tissue, carrying potent herbal bioactives deep into the root cortex.',
                ],
                [
                    'name' => 'Amla',
                    'botanical' => 'Phyllanthus Emblica',
                    'role' => 'Natural Vitamin C & Tannins',
                    'description' => 'Fortifies hair shafts against daily oxidative stress, strengthens brittle strands, and imparts natural lustrous shine.',
                ],
                [
                    'name' => 'Brahmi',
                    'botanical' => 'Bacopa Monnieri',
                    'role' => 'Calming & Cooling Herb',
                    'description' => 'Soothes stressed nerve endings on the scalp, cooling heat build-up and restoring harmonious balance to your nighttime ritual.',
                ],
            ],
            'applicatorHighlights' => [
                '5-Prong Scalp Comb Cap for direct root infusion',
                'Lightweight non-sticky daily ritual',
                '100% Herbal botanical formulation',
            ],
        ];

        return response()->json([
            'data' => $settings?->brand_content ?? $defaultBrand,
        ]);
    }

    public function certificates(): JsonResponse
    {
        $items = Certificate::published()
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $items->map(fn (Certificate $c) => $c->toApiArray())->values(),
        ]);
    }

    public function botanicals(): JsonResponse
    {
        $items = BotanicalIngredient::active()
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $items->map(fn (BotanicalIngredient $b) => $b->toApiArray())->values(),
        ]);
    }

    public function doctorProfile(): JsonResponse
    {
        $profile = DoctorProfile::first();
        if (! $profile || ! $profile->is_visible) {
            return response()->json(['data' => null]);
        }

        return response()->json(['data' => $profile->toApiArray()]);
    }

    public function activeCoupons(): JsonResponse
    {
        $now = now();
        $coupons = Coupon::where('is_active', true)
            ->where(function ($q) use ($now) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', $now);
            })
            ->where(function ($q) use ($now) {
                $q->whereNull('expiry_date')->orWhere('expiry_date', '>=', $now);
            })
            ->whereColumn('used_count', '<', 'usage_limit')
            ->orderByDesc('discount_value')
            ->get();

        return response()->json([
            'data' => $coupons->map(fn (Coupon $c) => $c->toApiArray())->values(),
        ]);
    }

    public function publicSettings(): JsonResponse
    {
        $settings = SiteSetting::first();
        if (! $settings) {
            return response()->json(['message' => 'Settings not initialized.'], 404);
        }

        $data = $settings->toApiArray();
        $data['contactEmail'] = 'yogineehealthcare@gmail.com';
        $data['instagramUrl'] = 'https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=ZDNlZDc0MzIxNw==';
        $data['manufacturer'] = 'Shri Shailam Ayurvedic Pharmacy, Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani - 591237';

        return response()->json(['data' => $data]);
    }
}
