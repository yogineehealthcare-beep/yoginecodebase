<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AdminActivity;
use App\Models\Announcement;
use App\Models\Banner;
use App\Models\BotanicalIngredient;
use App\Models\Category;
use App\Models\Certificate;
use App\Models\Coupon;
use App\Models\Customer;
use App\Models\DoctorProfile;
use App\Models\Faq;
use App\Models\HomepageSection;
use App\Models\Order;
use App\Models\OrderCancellationRequest;
use App\Models\PolicyPage;
use App\Models\Product;
use App\Models\ReviewMedia;
use App\Models\SiteSetting;
use App\Models\WhatsAppMessageLog;
use App\Services\OrderLifecycleService;
use App\Services\WhatsAppCloudService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminController extends Controller
{
    private function logActivity(Request $request, string $action, string $details): void
    {
        $admin = $request->user();
        AdminActivity::create([
            'action' => $action,
            'details' => $details,
            'admin_id' => $admin?->id,
            'admin_name' => $admin?->name ?? 'Administrator',
        ]);
    }

    public function dashboard(): JsonResponse
    {
        $orders = Order::confirmed()->get();
        $products = Product::all();

        return response()->json([
            'data' => [
                'totalSales' => (int) $orders->whereNotIn('fulfillment_status', ['cancelled', 'declined'])->sum('total_paise'),
                'totalRevenue' => (int) $orders->where('payment_status', 'paid')->sum('total_paise'),
                'totalOrders' => $orders->count(),
                'pendingOrders' => $orders->where('fulfillment_status', 'placed')->count(),
                'confirmedOrders' => $orders->whereIn('fulfillment_status', ['confirmed', 'accepted'])->count(),
                'packedOrders' => $orders->where('fulfillment_status', 'packed')->count(),
                'shippedOrders' => $orders->whereIn('fulfillment_status', ['shipped', 'dispatched', 'reached_nearest_hub', 'out_for_delivery'])->count(),
                'deliveredOrders' => $orders->where('fulfillment_status', 'delivered')->count(),
                'cancelledOrders' => $orders->whereIn('fulfillment_status', ['cancelled', 'declined'])->count(),
                'unconfirmedAttempts' => Order::attempts()->count(),
                'totalCustomers' => Customer::count(),
                'totalProducts' => $products->count(),
                'activeProducts' => $products->where('status', 'published')->count(),
                'outOfStockProducts' => $products->where('stock', '<=', 0)->count(),
                'lowStockProducts' => $products->filter(fn (Product $p) => $p->stock > 0 && $p->stock <= $p->low_stock_threshold)->count(),
            ],
        ]);
    }

    public function revenueChart(): JsonResponse
    {
        $rows = Order::confirmed()
            ->whereNotIn('fulfillment_status', ['cancelled', 'declined'])
            ->selectRaw('DATE(created_at) as d, SUM(total_paise) as rev, COUNT(*) as cnt')
            ->groupBy('d')
            ->orderBy('d')
            ->limit(30)
            ->get()
            ->map(fn ($r) => ['date' => (string) $r->d, 'revenue' => (int) $r->rev, 'orders' => (int) $r->cnt]);

        return response()->json(['data' => $rows]);
    }

    public function topProducts(Request $request): JsonResponse
    {
        $limit = max(1, min(20, (int) $request->query('limit', 5)));
        $rows = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.is_confirmed', true)
            ->whereNotIn('orders.fulfillment_status', ['cancelled', 'declined'])
            ->select('order_items.product_id', 'order_items.product_name', 'order_items.image', DB::raw('SUM(order_items.quantity) as sold_count'), DB::raw('SUM(order_items.quantity * order_items.price_paise) as rev'))
            ->groupBy('order_items.product_id', 'order_items.product_name', 'order_items.image')
            ->orderByDesc('sold_count')
            ->limit($limit)
            ->get()
            ->map(fn ($r) => [
                'productId' => (string) $r->product_id,
                'productName' => $r->product_name,
                'image' => $r->image ?? '',
                'soldCount' => (int) $r->sold_count,
                'revenuePaise' => (int) $r->rev,
            ]);

        return response()->json(['data' => $rows]);
    }

    public function activity(Request $request): JsonResponse
    {
        $limit = max(1, min(50, (int) $request->query('limit', 10)));
        $items = AdminActivity::orderByDesc('created_at')->limit($limit)->get();

        return response()->json(['data' => $items->map(fn (AdminActivity $a) => $a->toApiArray())->values()]);
    }

    public function products(Request $request): JsonResponse
    {
        $query = Product::with('variants');
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('name', 'like', "%{$search}%")->orWhere('sku', 'like', "%{$search}%");
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        $perPage = max(1, min(100, (int) ($request->query('perPage') ?? 20)));
        $paginated = $query->orderByDesc('id')->paginate($perPage);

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

    public function productShow(int $id): JsonResponse
    {
        $product = Product::with('variants')->find($id);
        if (! $product) {
            return response()->json(['message' => 'Product not found.'], 404);
        }

        return response()->json(['data' => $product->toApiArray()]);
    }

    public function productStore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'slug' => ['required', 'string', 'max:191', 'unique:products,slug'],
            'sku' => ['required', 'string', 'max:80', 'unique:products,sku'],
            'categoryId' => ['required', 'integer', 'exists:categories,id'],
            'description' => ['required', 'string'],
            'shortDescription' => ['nullable', 'string', 'max:500'],
            'ingredients' => ['nullable', 'string'],
            'usage' => ['nullable', 'string'],
            'safetyInfo' => ['nullable', 'string'],
            'additionalDetails' => ['nullable', 'string'],
            'mrpPaise' => ['required', 'integer', 'min:0'],
            'pricePaise' => ['required', 'integer', 'min:0'],
            'stock' => ['required', 'integer', 'min:0'],
            'weightGrams' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'lowStockThreshold' => ['sometimes', 'integer', 'min:0'],
            'images' => ['required_without:mediaItems', 'array'],
            'desktopCardImage' => ['nullable', 'string', 'max:500'],
            'mobileCardImage' => ['nullable', 'string', 'max:500'],
            'desktopCardImagePath' => ['nullable', 'string', 'max:500'],
            'mobileCardImagePath' => ['nullable', 'string', 'max:500'],
            'videoUrl' => ['nullable', 'string', 'max:500'],
            'mediaItems' => ['sometimes', 'array', 'min:1'],
            'mediaItems.*.id' => ['nullable', 'string', 'max:80'],
            'mediaItems.*.type' => ['required_with:mediaItems', 'in:image,video'],
            'mediaItems.*.url' => ['required_with:mediaItems', 'string', 'max:500'],
            'mediaItems.*.sortOrder' => ['nullable', 'integer', 'min:0'],
            'mediaItems.*.isEnabled' => ['nullable', 'boolean'],
            'mediaItems.*.isPrimary' => ['nullable', 'boolean'],
            'badge' => ['nullable', 'string', 'max:32'],
            'isFeatured' => ['sometimes', 'boolean'],
            'isBestSeller' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:published,draft,archived'],
            'variants' => ['sometimes', 'array'],
            'variants.*.id' => ['nullable', 'string', 'max:80'],
            'variants.*.name' => ['nullable', 'string', 'max:120'],
            'variants.*.sku' => ['nullable', 'string', 'max:80'],
            'variants.*.mrpPaise' => ['required', 'integer', 'min:0'],
            'variants.*.pricePaise' => ['required', 'integer', 'min:0'],
            'variants.*.stock' => ['required', 'integer', 'min:0'],
            'variants.*.weightGrams' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'variants.*.isDefault' => ['sometimes', 'boolean'],
            'certificate' => ['sometimes', 'nullable', 'array'],
            'certificate.enabled' => ['sometimes', 'boolean'],
            'certificate.title' => ['nullable', 'string', 'max:191'],
            'certificate.authority' => ['nullable', 'string', 'max:255'],
            'certificate.number' => ['nullable', 'string', 'max:191'],
            'certificate.issueDate' => ['nullable', 'string', 'max:80'],
            'certificate.filePath' => ['nullable', 'string', 'max:500'],
        ]);

        $certInput = is_array($validated['certificate'] ?? null) ? $validated['certificate'] : [];
        $certFilePath = array_key_exists('filePath', $certInput)
            ? Banner::normalizeStoredPath($certInput['filePath'] ? (string) $certInput['filePath'] : null, 'certificate.filePath')
            : null;
        $desktopCardPath = $this->resolveProductCardInput($request->all(), 'desktopCardImage', 'desktopCardImagePath', 'desktop_card_image');
        $mobileCardPath = $this->resolveProductCardInput($request->all(), 'mobileCardImage', 'mobileCardImagePath', 'mobile_card_image');

        $product = DB::transaction(function () use ($validated, $certInput, $certFilePath, $desktopCardPath, $mobileCardPath): Product {
            $rawMedia = $validated['mediaItems'] ?? [];
            if (empty($rawMedia)) {
                foreach ($validated['images'] ?? [] as $idx => $url) {
                    $rawMedia[] = [
                        'id' => 'pm-img-' . ($idx + 1),
                        'type' => 'image',
                        'url' => $url,
                        'sortOrder' => $idx,
                        'isEnabled' => true,
                        'isPrimary' => $idx === 0,
                    ];
                }
                if (! empty($validated['videoUrl'])) {
                    $rawMedia[] = [
                        'id' => 'pm-vid-1',
                        'type' => 'video',
                        'url' => $validated['videoUrl'],
                        'sortOrder' => count($rawMedia),
                        'isEnabled' => true,
                        'isPrimary' => false,
                    ];
                }
            }
            $syncedMedia = Product::syncMediaPayload($rawMedia);

            $p = Product::create([
                'category_id' => (int) $validated['categoryId'],
                'name' => $validated['name'],
                'slug' => $validated['slug'],
                'sku' => $validated['sku'],
                'description' => $validated['description'],
                'short_description' => $validated['shortDescription'] ?? '',
                'ingredients' => $validated['ingredients'] ?? '',
                'usage' => $validated['usage'] ?? '',
                'safety_info' => $validated['safetyInfo'] ?? '',
                'additional_details' => $validated['additionalDetails'] ?? null,
                'mrp_paise' => $validated['mrpPaise'],
                'price_paise' => $validated['pricePaise'],
                'stock' => $validated['stock'],
                'weight_grams' => isset($validated['weightGrams']) && $validated['weightGrams'] !== null ? (int) $validated['weightGrams'] : null,
                'low_stock_threshold' => $validated['lowStockThreshold'] ?? 10,
                'images' => $syncedMedia['images'],
                'desktop_card_image' => $desktopCardPath,
                'mobile_card_image' => $mobileCardPath,
                'video_url' => $syncedMedia['video_url'],
                'media_items' => $syncedMedia['media_items'],
                'badge' => $validated['badge'] ?? '',
                'is_featured' => (bool) ($validated['isFeatured'] ?? false),
                'is_best_seller' => (bool) ($validated['isBestSeller'] ?? false),
                'status' => $validated['status'] ?? 'published',
                'certificate_enabled' => (bool) ($certInput['enabled'] ?? false),
                'certificate_title' => isset($certInput['title']) ? trim((string) $certInput['title']) : null,
                'certificate_authority' => isset($certInput['authority']) ? trim((string) $certInput['authority']) : null,
                'certificate_number' => isset($certInput['number']) ? trim((string) $certInput['number']) : null,
                'certificate_issue_date' => isset($certInput['issueDate']) ? trim((string) $certInput['issueDate']) : null,
                'certificate_file_path' => $certFilePath,
            ]);

            $this->syncProductVariants($p, $validated['variants'] ?? []);

            return $p;
        });

        $this->logActivity($request, 'Product Created', "Created product: {$product->name}");

        return response()->json(['data' => $product->fresh('variants')->toApiArray()], 201);
    }

    public function productUpdate(Request $request, int $id): JsonResponse
    {
        $product = Product::find($id);
        if (! $product) {
            return response()->json(['message' => 'Product not found.'], 404);
        }

        $data = $request->all();
        $oldCertFile = $product->certificate_file_path;
        $newCertFile = $oldCertFile;
        $oldDesktopCardFile = $product->desktop_card_image;
        $newDesktopCardFile = $oldDesktopCardFile;
        $oldMobileCardFile = $product->mobile_card_image;
        $newMobileCardFile = $oldMobileCardFile;

        if (array_key_exists('desktopCardImage', $data) || array_key_exists('mobileCardImage', $data) || array_key_exists('desktopCardImagePath', $data) || array_key_exists('mobileCardImagePath', $data)) {
            $request->validate([
                'desktopCardImage' => ['nullable', 'string', 'max:500'],
                'mobileCardImage' => ['nullable', 'string', 'max:500'],
                'desktopCardImagePath' => ['nullable', 'string', 'max:500'],
                'mobileCardImagePath' => ['nullable', 'string', 'max:500'],
            ]);
        }

        if (array_key_exists('certificate', $data)) {
            $request->validate([
                'certificate' => ['nullable', 'array'],
                'certificate.enabled' => ['sometimes', 'boolean'],
                'certificate.title' => ['nullable', 'string', 'max:191'],
                'certificate.authority' => ['nullable', 'string', 'max:255'],
                'certificate.number' => ['nullable', 'string', 'max:191'],
                'certificate.issueDate' => ['nullable', 'string', 'max:80'],
                'certificate.filePath' => ['nullable', 'string', 'max:500'],
            ]);
        }

        if (array_key_exists('variants', $data)) {
            $request->validate([
                'variants' => ['nullable', 'array'],
                'variants.*.id' => ['nullable', 'string', 'max:80'],
                'variants.*.name' => ['nullable', 'string', 'max:120'],
                'variants.*.sku' => ['nullable', 'string', 'max:80'],
                'variants.*.mrpPaise' => ['required', 'integer', 'min:0'],
                'variants.*.pricePaise' => ['required', 'integer', 'min:0'],
                'variants.*.stock' => ['required', 'integer', 'min:0'],
                'variants.*.weightGrams' => ['nullable', 'integer', 'min:1', 'max:100000'],
                'variants.*.isDefault' => ['sometimes', 'boolean'],
            ]);
        }

        DB::transaction(function () use ($product, $data, &$newCertFile, &$newDesktopCardFile, &$newMobileCardFile): void {
            $map = [
                'name' => 'name',
                'slug' => 'slug',
                'sku' => 'sku',
                'categoryId' => 'category_id',
                'description' => 'description',
                'shortDescription' => 'short_description',
                'ingredients' => 'ingredients',
                'usage' => 'usage',
                'safetyInfo' => 'safety_info',
                'additionalDetails' => 'additional_details',
                'mrpPaise' => 'mrp_paise',
                'pricePaise' => 'price_paise',
                'stock' => 'stock',
                'weightGrams' => 'weight_grams',
                'lowStockThreshold' => 'low_stock_threshold',
                'images' => 'images',
                'videoUrl' => 'video_url',
                'badge' => 'badge',
                'isFeatured' => 'is_featured',
                'isBestSeller' => 'is_best_seller',
                'status' => 'status',
            ];

            $updates = [];
            foreach ($map as $camel => $col) {
                if (array_key_exists($camel, $data)) {
                    if ($col === 'weight_grams') {
                        $updates[$col] = ($data[$camel] === null || $data[$camel] === '') ? null : max(1, (int) $data[$camel]);
                    } else {
                        $updates[$col] = in_array($col, ['mrp_paise', 'price_paise', 'stock', 'low_stock_threshold'], true)
                            ? max(0, (int) $data[$camel])
                            : $data[$camel];
                    }
                }
            }

            if (array_key_exists('mediaItems', $data) && is_array($data['mediaItems'])) {
                $syncedMedia = Product::syncMediaPayload($data['mediaItems']);
                $updates['media_items'] = $syncedMedia['media_items'];
                $updates['images'] = $syncedMedia['images'];
                $updates['video_url'] = $syncedMedia['video_url'];
            } elseif (array_key_exists('images', $data) || array_key_exists('videoUrl', $data)) {
                $nextImages = array_key_exists('images', $data) && is_array($data['images'])
                    ? $data['images']
                    : ($product->images ?? []);
                $nextVideo = array_key_exists('videoUrl', $data)
                    ? $data['videoUrl']
                    : $product->video_url;
                $rawMedia = [];
                foreach ($nextImages as $idx => $url) {
                    $rawMedia[] = [
                        'id' => 'pm-img-' . ($idx + 1),
                        'type' => 'image',
                        'url' => $url,
                        'sortOrder' => $idx,
                        'isEnabled' => true,
                        'isPrimary' => $idx === 0,
                    ];
                }
                if (! empty($nextVideo)) {
                    $rawMedia[] = [
                        'id' => 'pm-vid-1',
                        'type' => 'video',
                        'url' => $nextVideo,
                        'sortOrder' => count($rawMedia),
                        'isEnabled' => true,
                        'isPrimary' => false,
                    ];
                }
                $syncedMedia = Product::syncMediaPayload($rawMedia);
                $updates['media_items'] = $syncedMedia['media_items'];
                $updates['images'] = $syncedMedia['images'];
                $updates['video_url'] = $syncedMedia['video_url'];
            }

            if (array_key_exists('certificate', $data)) {
                $cert = is_array($data['certificate']) ? $data['certificate'] : null;
                if ($cert === null) {
                    $updates['certificate_enabled'] = false;
                    $updates['certificate_title'] = null;
                    $updates['certificate_authority'] = null;
                    $updates['certificate_number'] = null;
                    $updates['certificate_issue_date'] = null;
                    $updates['certificate_file_path'] = null;
                    $newCertFile = null;
                } else {
                    if (array_key_exists('enabled', $cert)) {
                        $updates['certificate_enabled'] = $this->parseBool($cert['enabled'], false);
                    }
                    if (array_key_exists('title', $cert)) {
                        $updates['certificate_title'] = trim((string) ($cert['title'] ?? '')) ?: null;
                    }
                    if (array_key_exists('authority', $cert)) {
                        $updates['certificate_authority'] = trim((string) ($cert['authority'] ?? '')) ?: null;
                    }
                    if (array_key_exists('number', $cert)) {
                        $updates['certificate_number'] = trim((string) ($cert['number'] ?? '')) ?: null;
                    }
                    if (array_key_exists('issueDate', $cert)) {
                        $updates['certificate_issue_date'] = trim((string) ($cert['issueDate'] ?? '')) ?: null;
                    }
                    if (array_key_exists('filePath', $cert)) {
                        $normalized = Banner::normalizeStoredPath(
                            $cert['filePath'] ? (string) $cert['filePath'] : null,
                            'certificate.filePath',
                        );
                        $updates['certificate_file_path'] = $normalized;
                        $newCertFile = $normalized;
                    }
                }
            }

            if ($this->hasProductCardKey($data, 'desktopCardImage', 'desktopCardImagePath', 'desktop_card_image')) {
                $newDesktopCardFile = $this->resolveProductCardInput($data, 'desktopCardImage', 'desktopCardImagePath', 'desktop_card_image');
                $updates['desktop_card_image'] = $newDesktopCardFile;
            }
            if ($this->hasProductCardKey($data, 'mobileCardImage', 'mobileCardImagePath', 'mobile_card_image')) {
                $newMobileCardFile = $this->resolveProductCardInput($data, 'mobileCardImage', 'mobileCardImagePath', 'mobile_card_image');
                $updates['mobile_card_image'] = $newMobileCardFile;
            }

            if (! empty($updates)) {
                $product->update($updates);
            }

            if (array_key_exists('variants', $data) && is_array($data['variants'])) {
                $this->syncProductVariants($product, $data['variants']);
            }
        });

        $cleanupCandidates = [];
        if ($oldCertFile && $oldCertFile !== $newCertFile && Banner::isManagedPublicStoragePath($oldCertFile)) {
            $cleanupCandidates[] = $oldCertFile;
        }
        if ($oldDesktopCardFile && $oldDesktopCardFile !== $newDesktopCardFile && Banner::isManagedPublicStoragePath($oldDesktopCardFile)) {
            $cleanupCandidates[] = $oldDesktopCardFile;
        }
        if ($oldMobileCardFile && $oldMobileCardFile !== $newMobileCardFile && Banner::isManagedPublicStoragePath($oldMobileCardFile)) {
            $cleanupCandidates[] = $oldMobileCardFile;
        }
        if (! empty($cleanupCandidates)) {
            $this->deleteUnusedBannerFiles($cleanupCandidates);
        }

        $this->logActivity($request, 'Product Updated', "Updated product: {$product->name}");

        return response()->json(['data' => $product->fresh('variants')->toApiArray()]);
    }

    /**
     * Replace a product's variants preserving optional (NULL) pack size names.
     */
    private function syncProductVariants(Product $product, array $variants): void
    {
        $product->variants()->delete();

        foreach ($variants as $v) {
            if (! is_array($v)) {
                continue;
            }
            $rawName = isset($v['name']) ? trim((string) $v['name']) : '';
            $rawSku = isset($v['sku']) ? trim((string) $v['sku']) : '';

            $product->variants()->create([
                'name' => $rawName !== '' ? $rawName : null,
                'sku' => $rawSku !== '' ? $rawSku : $product->sku,
                'mrp_paise' => max(0, (int) ($v['mrpPaise'] ?? 0)),
                'price_paise' => max(0, (int) ($v['pricePaise'] ?? 0)),
                'stock' => max(0, (int) ($v['stock'] ?? 0)),
                'weight_grams' => isset($v['weightGrams']) && $v['weightGrams'] !== '' && $v['weightGrams'] !== null ? max(1, (int) $v['weightGrams']) : null,
                'is_default' => (bool) ($v['isDefault'] ?? false),
            ]);
        }
    }

    public function productDestroy(Request $request, int $id): JsonResponse
    {
        $product = Product::find($id);
        if ($product) {
            $name = $product->name;
            $product->delete();
            $this->logActivity($request, 'Product Deleted', "Deleted product: {$name}");
        }

        return response()->json(null, 204);
    }

    public function productToggleVisibility(Request $request, int $id): JsonResponse
    {
        $product = Product::findOrFail($id);
        $product->status = $product->status === 'published' ? 'draft' : 'published';
        $product->save();
        $this->logActivity($request, 'Product Visibility Changed', "{$product->name} -> {$product->status}");

        return response()->json(['data' => $product->fresh('variants')->toApiArray()]);
    }

    public function categories(): JsonResponse
    {
        $rows = Category::withCount('products')->orderBy('sort_order')->orderBy('id')->get();

        return response()->json(['data' => $rows->map(fn (Category $c) => $c->toApiArray())->values()]);
    }

    public function categoryStore(Request $request): JsonResponse
    {
        $v = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slug' => ['required', 'string', 'max:160', 'unique:categories,slug'],
            'description' => ['nullable', 'string'],
            'image' => ['nullable', 'string', 'max:500'],
            'sortOrder' => ['sometimes', 'integer'],
            'isActive' => ['sometimes', 'boolean'],
        ]);

        $cat = Category::create([
            'name' => $v['name'],
            'slug' => $v['slug'],
            'description' => $v['description'] ?? '',
            'image' => $v['image'] ?? '',
            'sort_order' => $v['sortOrder'] ?? 0,
            'is_active' => (bool) ($v['isActive'] ?? true),
        ]);
        $this->logActivity($request, 'Category Created', $cat->name);

        return response()->json(['data' => $cat->toApiArray()], 201);
    }

    public function categoryUpdate(Request $request, int $id): JsonResponse
    {
        $cat = Category::findOrFail($id);
        $data = $request->all();
        $cat->update([
            'name' => $data['name'] ?? $cat->name,
            'slug' => $data['slug'] ?? $cat->slug,
            'description' => $data['description'] ?? $cat->description,
            'image' => $data['image'] ?? $cat->image,
            'sort_order' => $data['sortOrder'] ?? $cat->sort_order,
            'is_active' => $data['isActive'] ?? $cat->is_active,
        ]);

        return response()->json(['data' => $cat->fresh()->toApiArray()]);
    }

    public function categoryDestroy(int $id): JsonResponse
    {
        Category::where('id', $id)->delete();

        return response()->json(null, 204);
    }

    public function categoryReorder(Request $request): JsonResponse
    {
        foreach ((array) $request->input('ids', []) as $i => $id) {
            Category::where('id', (int) $id)->update(['sort_order' => $i + 1]);
        }

        return response()->json(['message' => 'Reordered']);
    }

    public function orders(Request $request): JsonResponse
    {
        $scope = strtolower((string) $request->query('scope', 'confirmed'));

        return $this->listOrdersByScope($request, $scope === 'attempts' ? 'attempts' : 'confirmed');
    }

    public function paymentAttempts(Request $request): JsonResponse
    {
        return $this->listOrdersByScope($request, 'attempts');
    }

    private function listOrdersByScope(Request $request, string $scope): JsonResponse
    {
        $query = Order::with(['items', 'cancellationRequest'])->orderByDesc('created_at');
        if ($scope === 'attempts') {
            $query->attempts();
        } else {
            $query->confirmed();
        }

        if ($status = $request->query('status')) {
            $query->where('fulfillment_status', $status);
        }
        if ($payStatus = $request->query('paymentStatus')) {
            $query->where('payment_status', $payStatus);
        }
        if ($cancellationStatus = $request->query('cancellationStatus')) {
            if ($cancellationStatus === 'any') {
                $query->whereHas('cancellationRequests');
            } else {
                $query->whereHas('cancellationRequests', fn ($q) => $q->where('status', $cancellationStatus));
            }
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('order_number', 'like', "%{$search}%");
        }
        $paginated = $query->paginate(max(1, min(100, (int) ($request->query('perPage') ?? 20))));

        return response()->json([
            'data' => collect($paginated->items())->map(fn (Order $o) => $o->toApiArray())->values(),
            'meta' => [
                'currentPage' => $paginated->currentPage(),
                'lastPage' => $paginated->lastPage(),
                'perPage' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function orderShow(int $id): JsonResponse
    {
        $order = Order::with(['items', 'cancellationRequest'])->find($id);
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        return response()->json(['data' => $order->toApiArray()]);
    }

    public function orderUpdateStatus(Request $request, int $id): JsonResponse
    {
        $order = Order::with('items')->findOrFail($id);
        $v = $request->validate([
            'status' => ['required', 'string', 'max:40'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var OrderLifecycleService $lifecycle */
        $lifecycle = app(OrderLifecycleService::class);
        $admin = $request->user();
        $updated = $lifecycle->transitionStatus(
            $order,
            $v['status'],
            'admin_dashboard',
            $admin?->name ?? 'Admin Dashboard',
            $admin?->id ? (string) $admin->id : null,
            $v['note'] ?? null,
        );

        $this->logActivity($request, 'Order Status Updated', "{$updated->order_number} -> {$updated->fulfillment_status}");

        return response()->json(['data' => $updated->toApiArray()]);
    }

    public function orderUpdatePaymentStatus(Request $request, int $id): JsonResponse
    {
        $order = Order::with('items')->findOrFail($id);
        $v = $request->validate(['status' => ['required', 'in:pending,paid,failed,refunded']]);
        $order->update(['payment_status' => $v['status']]);
        $this->logActivity($request, 'Payment Status Updated', "{$order->order_number} -> {$v['status']}");

        return response()->json(['data' => $order->fresh('items')->toApiArray()]);
    }

    public function orderUpdateRefundStatus(Request $request, int $id): JsonResponse
    {
        $order = Order::with('items')->findOrFail($id);
        $v = $request->validate([
            'status' => ['required', 'in:none,requested,processing,refunded'],
            'note' => ['nullable', 'string'],
        ]);
        $order->update(['refund_status' => $v['status'], 'refund_note' => $v['note'] ?? $order->refund_note]);

        return response()->json(['data' => $order->fresh(['items', 'cancellationRequest'])->toApiArray()]);
    }

    public function approveCancellationRequest(Request $request, int $id): JsonResponse
    {
        $order = Order::with(['items', 'cancellationRequest'])->findOrFail($id);
        $v = $request->validate(['adminResponse' => ['nullable', 'string', 'max:500']]);
        $note = trim((string) ($v['adminResponse'] ?? ''));
        $admin = $request->user();

        $updated = DB::transaction(function () use ($order, $admin, $note): Order {
            /** @var Order $locked */
            $locked = Order::with('items')->whereKey($order->id)->lockForUpdate()->firstOrFail();
            $cancelReq = $locked->cancellationRequests()
                ->where('status', OrderCancellationRequest::STATUS_REQUESTED)
                ->latest('id')
                ->first();

            if (! $cancelReq) {
                throw ValidationException::withMessages([
                    'cancellation' => ['No pending cancellation request exists for this order.'],
                ]);
            }

            if (! in_array($locked->fulfillment_status, ['placed', 'confirmed', 'accepted', 'packed'], true)) {
                throw ValidationException::withMessages([
                    'cancellation' => ['This order can no longer be cancelled at its current fulfillment stage.'],
                ]);
            }

            $cancelReq->update([
                'status' => OrderCancellationRequest::STATUS_APPROVED,
                'admin_response' => $note !== '' ? $note : 'Cancellation approved by store admin.',
                'reviewed_by_admin_id' => $admin?->id,
                'reviewed_at' => now(),
            ]);

            /** @var OrderLifecycleService $lifecycle */
            $lifecycle = app(OrderLifecycleService::class);

            return $lifecycle->transitionStatus(
                $locked,
                'cancelled',
                'admin_dashboard',
                $admin?->name ?? 'Admin Dashboard',
                $admin?->id ? (string) $admin->id : null,
                'Cancellation request approved'.($note !== '' ? ": {$note}" : ''),
            );
        });

        $this->logActivity($request, 'Cancellation Request Approved', "{$updated->order_number}");

        return response()->json(['data' => $updated->fresh(['items', 'cancellationRequest'])->toApiArray()]);
    }

    public function rejectCancellationRequest(Request $request, int $id): JsonResponse
    {
        $order = Order::with(['items', 'cancellationRequest'])->findOrFail($id);
        $v = $request->validate(['adminResponse' => ['nullable', 'string', 'max:500']]);
        $note = trim((string) ($v['adminResponse'] ?? ''));
        if ($note === '') {
            $note = 'Cancellation request declined; order remains active.';
        }
        $admin = $request->user();

        $updated = DB::transaction(function () use ($order, $admin, $note): Order {
            /** @var Order $locked */
            $locked = Order::with('items')->whereKey($order->id)->lockForUpdate()->firstOrFail();
            $cancelReq = $locked->cancellationRequests()
                ->where('status', OrderCancellationRequest::STATUS_REQUESTED)
                ->latest('id')
                ->first();

            if (! $cancelReq) {
                throw ValidationException::withMessages([
                    'cancellation' => ['No pending cancellation request exists for this order.'],
                ]);
            }

            $cancelReq->update([
                'status' => OrderCancellationRequest::STATUS_REJECTED,
                'admin_response' => $note,
                'reviewed_by_admin_id' => $admin?->id,
                'reviewed_at' => now(),
            ]);

            $history = is_array($locked->status_history) ? $locked->status_history : [];
            $history[] = [
                'fromStatus' => $locked->fulfillment_status,
                'toStatus' => $locked->fulfillment_status,
                'timestamp' => now()->toIso8601String(),
                'note' => "Cancellation request rejected: {$note}",
                'actorType' => 'admin_dashboard',
                'actorLabel' => $admin?->name ?? 'Admin Dashboard',
                'adminId' => $admin?->id ? (string) $admin->id : null,
            ];

            $locked->update(['status_history' => $history]);

            return $locked->fresh(['items', 'cancellationRequest']);
        });

        $this->logActivity($request, 'Cancellation Request Rejected', "{$updated->order_number}");

        return response()->json(['data' => $updated->toApiArray()]);
    }

    public function coupons(): JsonResponse
    {
        return response()->json(['data' => Coupon::orderByDesc('id')->get()->map(fn (Coupon $c) => $c->toApiArray())->values()]);
    }

    public function couponStore(Request $request): JsonResponse
    {
        $v = $request->validate([
            'code' => ['required', 'string', 'max:60', 'unique:coupons,code'],
            'discountType' => ['required', 'in:percentage,fixed'],
            'discountValue' => ['required', 'integer', 'min:1'],
            'minOrderPaise' => ['sometimes', 'integer', 'min:0'],
            'maxDiscountPaise' => ['nullable', 'integer', 'min:0'],
            'startDate' => ['required', 'date'],
            'expiryDate' => ['required', 'date'],
            'usageLimit' => ['sometimes', 'integer', 'min:1'],
            'isActive' => ['sometimes', 'boolean'],
        ]);

        $c = Coupon::create([
            'code' => strtoupper(trim($v['code'])),
            'discount_type' => $v['discountType'],
            'discount_value' => $v['discountValue'],
            'min_order_paise' => $v['minOrderPaise'] ?? 0,
            'max_discount_paise' => $v['maxDiscountPaise'] ?? null,
            'start_date' => $v['startDate'],
            'expiry_date' => $v['expiryDate'],
            'usage_limit' => $v['usageLimit'] ?? 100,
            'is_active' => (bool) ($v['isActive'] ?? true),
        ]);

        return response()->json(['data' => $c->toApiArray()], 201);
    }

    public function couponUpdate(Request $request, int $id): JsonResponse
    {
        $c = Coupon::findOrFail($id);
        $d = $request->all();
        $c->update([
            'code' => isset($d['code']) ? strtoupper(trim($d['code'])) : $c->code,
            'discount_type' => $d['discountType'] ?? $c->discount_type,
            'discount_value' => $d['discountValue'] ?? $c->discount_value,
            'min_order_paise' => $d['minOrderPaise'] ?? $c->min_order_paise,
            'max_discount_paise' => array_key_exists('maxDiscountPaise', $d) ? $d['maxDiscountPaise'] : $c->max_discount_paise,
            'start_date' => $d['startDate'] ?? $c->start_date,
            'expiry_date' => $d['expiryDate'] ?? $c->expiry_date,
            'usage_limit' => $d['usageLimit'] ?? $c->usage_limit,
            'is_active' => $d['isActive'] ?? $c->is_active,
        ]);

        return response()->json(['data' => $c->fresh()->toApiArray()]);
    }

    public function couponDestroy(int $id): JsonResponse
    {
        Coupon::where('id', $id)->delete();

        return response()->json(null, 204);
    }

    public function banners(Request $request): JsonResponse
    {
        $query = Banner::orderBy('sort_order')->orderBy('id');
        if ($placement = $request->query('placement')) {
            $query->where('placement', $placement);
        }

        return response()->json(['data' => $query->get()->map(fn (Banner $b) => $b->toApiArray())->values()]);
    }

    public function bannerStore(Request $request): JsonResponse
    {
        $request->validate([
            'title' => ['nullable', 'string', 'max:191'],
            'heading' => ['nullable', 'string', 'max:191'],
            'placement' => ['nullable', 'in:banner_1,banner_2'],
            'media_type' => ['nullable', 'in:image,video'],
            'mediaType' => ['nullable', 'in:image,video'],
            'duration_seconds' => ['nullable', 'integer', 'min:2', 'max:120'],
            'durationSeconds' => ['nullable', 'integer', 'min:2', 'max:120'],
            'duration' => ['nullable', 'integer', 'min:2', 'max:120'],
        ]);

        $d = $request->all();
        $warnings = [];

        $mediaType = $d['mediaType'] ?? $d['media_type'] ?? 'image';
        $desktopPath = $this->resolveBannerMediaField($request, ['desktop_image', 'desktopImage', 'desktopImagePath'], true, 'desktop', $warnings);
        $mobilePath = $this->resolveBannerMediaField($request, ['mobile_image', 'mobileImage', 'mobileImagePath'], true, 'mobile', $warnings);
        $posterPath = $this->resolveBannerMediaField($request, ['poster_image', 'posterImage'], true, 'desktop', $warnings);
        $videoPath = $this->resolveBannerMediaField($request, ['video', 'video_file', 'video_url', 'videoUrl'], false, null, $warnings);

        if (! $desktopPath) {
            $desktopPath = $posterPath ?: '/assets/banners/campaign-brand-hero-desktop.webp';
        }
        if (! $mobilePath) {
            $mobilePath = $desktopPath;
        }

        $b = Banner::create([
            'placement' => $d['placement'] ?? 'banner_1',
            'media_type' => $mediaType,
            'title' => trim((string) ($d['title'] ?? $d['heading'] ?? '')),
            'subheading' => trim((string) ($d['subheading'] ?? '')),
            'subtitle' => trim((string) ($d['subtitle'] ?? '')),
            'description' => trim((string) ($d['description'] ?? '')),
            'desktop_image' => $desktopPath,
            'mobile_image' => $mobilePath,
            'desktop_backup_image' => $this->resolveOptionalStoredPath($d['desktopBackupImage'] ?? $d['desktop_backup_image'] ?? null, 'desktopBackupImage'),
            'mobile_backup_image' => $this->resolveOptionalStoredPath($d['mobileBackupImage'] ?? $d['mobile_backup_image'] ?? null, 'mobileBackupImage'),
            'adaptation_report' => is_array($d['adaptationReport'] ?? null) ? $d['adaptationReport'] : null,
            'video_url' => $videoPath,
            'poster_image' => $posterPath,
            'focal_point' => $d['focalPoint'] ?? $d['focal_point'] ?? 'center center',
            'index_caption' => $d['indexCaption'] ?? $d['index_caption'] ?? null,
            'button_text' => array_key_exists('buttonText', $d) || array_key_exists('button_text', $d) || array_key_exists('cta_text', $d)
                ? trim((string) ($d['buttonText'] ?? $d['button_text'] ?? $d['cta_text'] ?? ''))
                : '',
            'button_link' => trim((string) ($d['buttonLink'] ?? $d['button_link'] ?? $d['cta_url'] ?? '')) ?: '/shop',
            'secondary_button_text' => $d['secondaryButtonText'] ?? $d['secondary_button_text'] ?? null,
            'secondary_button_link' => $d['secondaryButtonLink'] ?? $d['secondary_button_link'] ?? null,
            'sort_order' => (int) ($d['sortOrder'] ?? $d['sort_order'] ?? 1),
            'duration_seconds' => max(2, min(120, (int) ($d['durationSeconds'] ?? $d['duration_seconds'] ?? $d['duration'] ?? 7))),
            'is_active' => $this->parseBool($d['isActive'] ?? $d['is_active'] ?? $d['active'] ?? true, true),
            'start_date' => $d['startDate'] ?? $d['start_date'] ?? null,
            'end_date' => $d['endDate'] ?? $d['end_date'] ?? null,
        ]);

        $this->logActivity($request, 'Banner Created', "Created banner '{$b->title}' ({$b->placement})");

        $payload = ['data' => $b->toApiArray()];
        if ($warnings !== []) {
            $payload['warnings'] = $warnings;
        }

        return response()->json($payload, 201);
    }

    public function bannerUpdate(Request $request, int $id): JsonResponse
    {
        $b = Banner::findOrFail($id);
        $d = $request->all();
        $warnings = [];
        $oldPaths = [$b->desktop_image, $b->mobile_image, $b->desktop_backup_image, $b->mobile_backup_image, $b->poster_image, $b->video_url];

        $newDesktop = $b->desktop_image;
        if ($this->hasAnyInputOrFile($request, ['desktop_image', 'desktopImage', 'desktopImagePath'])) {
            $resolved = $this->resolveBannerMediaField($request, ['desktop_image', 'desktopImage', 'desktopImagePath'], true, 'desktop', $warnings);
            if ($resolved !== null) {
                $newDesktop = $resolved;
            }
        }

        $newMobile = $b->mobile_image;
        if ($this->hasAnyInputOrFile($request, ['mobile_image', 'mobileImage', 'mobileImagePath'])) {
            $resolved = $this->resolveBannerMediaField($request, ['mobile_image', 'mobileImage', 'mobileImagePath'], true, 'mobile', $warnings);
            if ($resolved !== null) {
                $newMobile = $resolved;
            }
        }

        $newPoster = $b->poster_image;
        if ($this->hasAnyInputOrFile($request, ['poster_image', 'posterImage'])) {
            $newPoster = $this->resolveBannerMediaField($request, ['poster_image', 'posterImage'], true, 'desktop', $warnings);
        }

        $newVideo = $b->video_url;
        if ($this->hasAnyInputOrFile($request, ['video', 'video_file', 'video_url', 'videoUrl'])) {
            $newVideo = $this->resolveBannerMediaField($request, ['video', 'video_file', 'video_url', 'videoUrl'], false, null, $warnings);
        }

        $newDesktopBackup = array_key_exists('desktopBackupImage', $d) || array_key_exists('desktop_backup_image', $d)
            ? $this->resolveOptionalStoredPath($d['desktopBackupImage'] ?? $d['desktop_backup_image'] ?? null, 'desktopBackupImage')
            : $b->desktop_backup_image;
        $newMobileBackup = array_key_exists('mobileBackupImage', $d) || array_key_exists('mobile_backup_image', $d)
            ? $this->resolveOptionalStoredPath($d['mobileBackupImage'] ?? $d['mobile_backup_image'] ?? null, 'mobileBackupImage')
            : $b->mobile_backup_image;
        $newAdaptationReport = array_key_exists('adaptationReport', $d)
            ? (is_array($d['adaptationReport']) ? $d['adaptationReport'] : null)
            : $b->adaptation_report;

        $b->update([
            'placement' => $d['placement'] ?? $b->placement,
            'media_type' => $d['mediaType'] ?? $d['media_type'] ?? $b->media_type,
            'title' => array_key_exists('title', $d)
                ? trim((string) ($d['title'] ?? ''))
                : (array_key_exists('heading', $d) ? trim((string) ($d['heading'] ?? '')) : $b->title),
            'subheading' => array_key_exists('subheading', $d) ? (string) ($d['subheading'] ?? '') : $b->subheading,
            'subtitle' => array_key_exists('subtitle', $d) ? (string) ($d['subtitle'] ?? '') : $b->subtitle,
            'description' => array_key_exists('description', $d) ? (string) ($d['description'] ?? '') : $b->description,
            'desktop_image' => $newDesktop,
            'mobile_image' => $newMobile,
            'desktop_backup_image' => $newDesktopBackup,
            'mobile_backup_image' => $newMobileBackup,
            'adaptation_report' => $newAdaptationReport,
            'video_url' => $newVideo,
            'poster_image' => $newPoster,
            'focal_point' => $d['focalPoint'] ?? $d['focal_point'] ?? $b->focal_point ?? 'center center',
            'index_caption' => array_key_exists('indexCaption', $d) ? $d['indexCaption'] : ($d['index_caption'] ?? $b->index_caption),
            'button_text' => array_key_exists('buttonText', $d)
                ? trim((string) ($d['buttonText'] ?? ''))
                : (array_key_exists('button_text', $d)
                    ? trim((string) ($d['button_text'] ?? ''))
                    : (array_key_exists('cta_text', $d) ? trim((string) ($d['cta_text'] ?? '')) : ($b->button_text ?? ''))),
            'button_link' => array_key_exists('buttonLink', $d) || array_key_exists('button_link', $d) || array_key_exists('cta_url', $d)
                ? (trim((string) ($d['buttonLink'] ?? $d['button_link'] ?? $d['cta_url'] ?? '')) ?: '/shop')
                : $b->button_link,
            'secondary_button_text' => array_key_exists('secondaryButtonText', $d) ? $d['secondaryButtonText'] : ($d['secondary_button_text'] ?? $b->secondary_button_text),
            'secondary_button_link' => array_key_exists('secondaryButtonLink', $d) ? $d['secondaryButtonLink'] : ($d['secondary_button_link'] ?? $b->secondary_button_link),
            'sort_order' => isset($d['sortOrder']) ? (int) $d['sortOrder'] : (isset($d['sort_order']) ? (int) $d['sort_order'] : $b->sort_order),
            'duration_seconds' => isset($d['durationSeconds']) ? max(2, min(120, (int) $d['durationSeconds'])) : (isset($d['duration_seconds']) ? max(2, min(120, (int) $d['duration_seconds'])) : (isset($d['duration']) ? max(2, min(120, (int) $d['duration'])) : ($b->duration_seconds ?? 7))),
            'is_active' => $this->hasAnyInputOrFile($request, ['isActive', 'is_active', 'active'])
                ? $this->parseBool($d['isActive'] ?? $d['is_active'] ?? $d['active'], $b->is_active)
                : $b->is_active,
            'start_date' => array_key_exists('startDate', $d) ? $d['startDate'] : ($d['start_date'] ?? $b->start_date),
            'end_date' => array_key_exists('endDate', $d) ? $d['endDate'] : ($d['end_date'] ?? $b->end_date),
        ]);

        // Clean up replaced storage files only after DB update succeeds and only if unreferenced elsewhere
        $replacedPaths = array_diff(array_filter($oldPaths), array_filter([$newDesktop, $newMobile, $newDesktopBackup, $newMobileBackup, $newPoster, $newVideo]));
        $this->deleteUnusedBannerFiles(array_values($replacedPaths));

        $this->logActivity($request, 'Banner Updated', "Updated banner '{$b->title}'");

        $payload = ['data' => $b->fresh()->toApiArray()];
        if ($warnings !== []) {
            $payload['warnings'] = $warnings;
        }

        return response()->json($payload);
    }

    public function bannerDestroy(int $id): JsonResponse
    {
        $b = Banner::find($id);
        if (! $b) {
            return response()->json(null, 204);
        }

        $oldPaths = array_filter([
            $b->desktop_image,
            $b->mobile_image,
            $b->desktop_backup_image,
            $b->mobile_backup_image,
            $b->poster_image,
            $b->video_url,
        ]);
        $b->delete();
        $this->deleteUnusedBannerFiles($oldPaths);

        return response()->json(null, 204);
    }

    public function bannerReorder(Request $request): JsonResponse
    {
        foreach ((array) $request->input('ids', []) as $i => $id) {
            Banner::where('id', (int) $id)->update(['sort_order' => $i + 1]);
        }

        return response()->json(['message' => 'Reordered']);
    }

    public function certificates(): JsonResponse
    {
        $items = Certificate::orderBy('sort_order')->orderBy('id')->get();

        return response()->json([
            'data' => $items->map(fn (Certificate $c) => $c->toApiArray())->values(),
        ]);
    }

    public function certificateStore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:191'],
            'issuingOrganization' => ['required', 'string', 'max:191'],
            'issuedDate' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'imageUrl' => ['nullable', 'string', 'max:500'],
            'imagePath' => ['nullable', 'string', 'max:500'],
            'pdfUrl' => ['nullable', 'string', 'max:500'],
            'pdfPath' => ['nullable', 'string', 'max:500'],
            'sortOrder' => ['sometimes', 'integer', 'min:1'],
            'isPublished' => ['sometimes', 'boolean'],
        ]);

        $imagePath = null;
        if ($request->hasFile('image')) {
            $file = $request->file('image');
            $this->validateSafeImageUpload($file, 'image');
            $imagePath = Storage::disk('public')->putFile('certificates', $file);
        } else {
            $rawImage = $validated['imagePath'] ?? $validated['imageUrl'] ?? null;
            $imagePath = Certificate::normalizeImagePath($rawImage);
        }

        $pdfPath = null;
        if ($request->hasFile('pdf')) {
            $file = $request->file('pdf');
            $this->validateSafePdfUpload($file, 'pdf');
            $pdfPath = Storage::disk('public')->putFile('certificates', $file);
        } else {
            $rawPdf = $validated['pdfPath'] ?? $validated['pdfUrl'] ?? null;
            $pdfPath = Certificate::normalizePdfPath($rawPdf);
        }

        $nextOrder = (int) ($validated['sortOrder'] ?? ((Certificate::max('sort_order') ?? 0) + 1));

        $certificate = Certificate::create([
            'title' => trim($validated['title']),
            'issuing_organization' => trim($validated['issuingOrganization']),
            'issued_date' => isset($validated['issuedDate']) ? trim((string) $validated['issuedDate']) : null,
            'description' => isset($validated['description']) ? trim((string) $validated['description']) : null,
            'image_path' => $imagePath,
            'pdf_path' => $pdfPath,
            'sort_order' => max(1, $nextOrder),
            'is_published' => $this->parseBool($validated['isPublished'] ?? true, true),
        ]);

        $this->logActivity($request, 'Certificate Created', "Added certificate '{$certificate->title}'");

        return response()->json(['data' => $certificate->toApiArray()], 201);
    }

    public function certificateUpdate(Request $request, int $id): JsonResponse
    {
        $certificate = Certificate::findOrFail($id);
        $oldPaths = array_filter([$certificate->image_path, $certificate->pdf_path]);

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:191'],
            'issuingOrganization' => ['sometimes', 'required', 'string', 'max:191'],
            'issuedDate' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
            'imageUrl' => ['nullable', 'string', 'max:500'],
            'imagePath' => ['nullable', 'string', 'max:500'],
            'pdfUrl' => ['nullable', 'string', 'max:500'],
            'pdfPath' => ['nullable', 'string', 'max:500'],
            'sortOrder' => ['sometimes', 'integer', 'min:1'],
            'isPublished' => ['sometimes', 'boolean'],
        ]);

        $newImagePath = $certificate->image_path;
        if ($request->hasFile('image')) {
            $file = $request->file('image');
            $this->validateSafeImageUpload($file, 'image');
            $newImagePath = Storage::disk('public')->putFile('certificates', $file);
        } elseif ($this->hasAnyInputOrFile($request, ['imagePath', 'imageUrl'])) {
            $rawImage = $request->exists('imagePath') ? $request->input('imagePath') : $request->input('imageUrl');
            $newImagePath = Certificate::normalizeImagePath($rawImage);
        }

        $newPdfPath = $certificate->pdf_path;
        if ($request->hasFile('pdf')) {
            $file = $request->file('pdf');
            $this->validateSafePdfUpload($file, 'pdf');
            $newPdfPath = Storage::disk('public')->putFile('certificates', $file);
        } elseif ($this->hasAnyInputOrFile($request, ['pdfPath', 'pdfUrl'])) {
            $rawPdf = $request->exists('pdfPath') ? $request->input('pdfPath') : $request->input('pdfUrl');
            $newPdfPath = Certificate::normalizePdfPath($rawPdf);
        }

        $certificate->update([
            'title' => array_key_exists('title', $validated) ? trim((string) $validated['title']) : $certificate->title,
            'issuing_organization' => array_key_exists('issuingOrganization', $validated) ? trim((string) $validated['issuingOrganization']) : $certificate->issuing_organization,
            'issued_date' => array_key_exists('issuedDate', $validated) ? trim((string) ($validated['issuedDate'] ?? '')) : $certificate->issued_date,
            'description' => array_key_exists('description', $validated) ? trim((string) ($validated['description'] ?? '')) : $certificate->description,
            'image_path' => $newImagePath,
            'pdf_path' => $newPdfPath,
            'sort_order' => array_key_exists('sortOrder', $validated) ? max(1, (int) $validated['sortOrder']) : $certificate->sort_order,
            'is_published' => $this->hasAnyInputOrFile($request, ['isPublished'])
                ? $this->parseBool($request->input('isPublished'), $certificate->is_published)
                : $certificate->is_published,
        ]);

        $replacedPaths = array_diff($oldPaths, array_filter([$newImagePath, $newPdfPath]));
        $this->deleteUnusedBannerFiles(array_values($replacedPaths));

        $this->logActivity($request, 'Certificate Updated', "Updated certificate '{$certificate->title}'");

        return response()->json(['data' => $certificate->fresh()->toApiArray()]);
    }

    public function certificateDestroy(Request $request, int $id): JsonResponse
    {
        $certificate = Certificate::find($id);
        if (! $certificate) {
            return response()->json(null, 204);
        }

        $title = $certificate->title;
        $oldPaths = array_filter([$certificate->image_path, $certificate->pdf_path]);
        $certificate->delete();
        $this->deleteUnusedBannerFiles($oldPaths);
        $this->logActivity($request, 'Certificate Deleted', "Removed certificate '{$title}'");

        return response()->json(null, 204);
    }

    public function certificateReorder(Request $request): JsonResponse
    {
        foreach ((array) $request->input('ids', []) as $i => $id) {
            Certificate::where('id', (int) $id)->update(['sort_order' => $i + 1]);
        }

        return response()->json(['message' => 'Reordered']);
    }

    public function botanicals(): JsonResponse
    {
        $items = BotanicalIngredient::orderBy('sort_order')->orderBy('id')->get();

        return response()->json([
            'data' => $items->map(fn (BotanicalIngredient $b) => $b->toApiArray())->values(),
        ]);
    }

    public function botanicalStore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'scientificName' => ['required', 'string', 'max:160'],
            'partUsed' => ['nullable', 'string', 'max:120'],
            'quantity' => ['nullable', 'string', 'max:60'],
            'tagline' => ['nullable', 'string', 'max:191'],
            'description' => ['nullable', 'string', 'max:2000'],
            'sortOrder' => ['nullable', 'integer', 'min:1'],
            'isActive' => ['nullable'],
        ]);

        $item = BotanicalIngredient::create([
            'name' => trim($validated['name']),
            'scientific_name' => trim($validated['scientificName']),
            'part_used' => isset($validated['partUsed']) ? trim((string) $validated['partUsed']) : '',
            'quantity' => isset($validated['quantity']) ? trim((string) $validated['quantity']) : '',
            'tagline' => isset($validated['tagline']) ? trim((string) $validated['tagline']) : '',
            'description' => isset($validated['description']) ? trim((string) $validated['description']) : '',
            'sort_order' => max(1, (int) ($validated['sortOrder'] ?? (BotanicalIngredient::max('sort_order') + 1))),
            'is_active' => $this->parseBool($request->input('isActive', true), true),
        ]);

        $this->logActivity($request, 'Botanical Added', "Added botanical ingredient '{$item->name}'");

        return response()->json(['data' => $item->toApiArray()], 201);
    }

    public function botanicalUpdate(Request $request, int $id): JsonResponse
    {
        $item = BotanicalIngredient::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'scientificName' => ['sometimes', 'required', 'string', 'max:160'],
            'partUsed' => ['sometimes', 'nullable', 'string', 'max:120'],
            'quantity' => ['sometimes', 'nullable', 'string', 'max:60'],
            'tagline' => ['sometimes', 'nullable', 'string', 'max:191'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'sortOrder' => ['sometimes', 'integer', 'min:1'],
            'isActive' => ['sometimes'],
        ]);

        $item->update([
            'name' => array_key_exists('name', $validated) ? trim($validated['name']) : $item->name,
            'scientific_name' => array_key_exists('scientificName', $validated) ? trim($validated['scientificName']) : $item->scientific_name,
            'part_used' => array_key_exists('partUsed', $validated) ? trim((string) ($validated['partUsed'] ?? '')) : $item->part_used,
            'quantity' => array_key_exists('quantity', $validated) ? trim((string) ($validated['quantity'] ?? '')) : $item->quantity,
            'tagline' => array_key_exists('tagline', $validated) ? trim((string) ($validated['tagline'] ?? '')) : $item->tagline,
            'description' => array_key_exists('description', $validated) ? trim((string) ($validated['description'] ?? '')) : $item->description,
            'sort_order' => array_key_exists('sortOrder', $validated) ? max(1, (int) $validated['sortOrder']) : $item->sort_order,
            'is_active' => $this->hasAnyInputOrFile($request, ['isActive'])
                ? $this->parseBool($request->input('isActive'), $item->is_active)
                : $item->is_active,
        ]);

        $this->logActivity($request, 'Botanical Updated', "Updated botanical ingredient '{$item->name}'");

        return response()->json(['data' => $item->fresh()->toApiArray()]);
    }

    public function botanicalDestroy(Request $request, int $id): JsonResponse
    {
        $item = BotanicalIngredient::find($id);
        if (! $item) {
            return response()->json(null, 204);
        }

        $name = $item->name;
        $item->delete();
        $this->logActivity($request, 'Botanical Deleted', "Deleted botanical ingredient '{$name}'");

        return response()->json(null, 204);
    }

    public function botanicalReorder(Request $request): JsonResponse
    {
        foreach ((array) $request->input('ids', []) as $i => $id) {
            BotanicalIngredient::where('id', (int) $id)->update(['sort_order' => $i + 1]);
        }

        return response()->json(['message' => 'Reordered']);
    }

    public function doctorProfile(): JsonResponse
    {
        $profile = DoctorProfile::first();
        if (! $profile) {
            $profile = DoctorProfile::create([
                'section_heading' => 'Doctor Profile',
                'full_name' => 'Dr. Amol Magadum',
                'designation' => 'DOCTOR',
                'qualifications' => 'B.A.M.S. | M.D. (Ayurveda)',
                'photo_path' => 'doctor/dr-amol-magadum.jpg',
                'is_visible' => true,
            ]);
        }

        return response()->json(['data' => $profile->toApiArray()]);
    }

    public function doctorProfileUpdate(Request $request): JsonResponse
    {
        $profile = DoctorProfile::first();
        if (! $profile) {
            $profile = DoctorProfile::create([
                'full_name' => 'Dr. Amol Magadum',
                'designation' => 'DOCTOR',
                'qualifications' => 'B.A.M.S. | M.D. (Ayurveda)',
                'is_visible' => true,
            ]);
        }

        $oldPhoto = $profile->photo_path;

        $validated = $request->validate([
            'sectionHeading' => ['nullable', 'string', 'max:191'],
            'introText' => ['nullable', 'string', 'max:1500'],
            'fullName' => ['sometimes', 'required', 'string', 'max:191'],
            'designation' => ['nullable', 'string', 'max:191'],
            'qualifications' => ['nullable', 'string', 'max:255'],
            'specializations' => ['nullable', 'string', 'max:1500'],
            'experience' => ['nullable', 'string', 'max:191'],
            'biography' => ['nullable', 'string', 'max:3000'],
            'formulationRole' => ['nullable', 'string', 'max:1500'],
            'credentials' => ['nullable', 'string', 'max:1500'],
            'photoPath' => ['nullable', 'string', 'max:500'],
            'photoUrl' => ['nullable', 'string', 'max:500'],
            'isVisible' => ['sometimes'],
        ]);

        $newPhoto = $profile->photo_path;
        if ($request->hasFile('photo')) {
            $file = $request->file('photo');
            $this->validateSafeImageUpload($file, 'photo');
            $newPhoto = Storage::disk('public')->putFile('doctor', $file);
        } elseif ($this->hasAnyInputOrFile($request, ['photoPath', 'photoUrl'])) {
            $raw = $request->exists('photoPath') ? $request->input('photoPath') : $request->input('photoUrl');
            if ($raw === null || trim((string) $raw) === '') {
                $newPhoto = null;
            } else {
                $newPhoto = Banner::normalizeStoredPath((string) $raw, 'photoPath');
            }
        }

        $nullableTrim = static fn (mixed $v): ?string => ($v === null || trim((string) $v) === '') ? null : trim((string) $v);

        $profile->update([
            'section_heading' => array_key_exists('sectionHeading', $validated) ? $nullableTrim($validated['sectionHeading']) : $profile->section_heading,
            'intro_text' => array_key_exists('introText', $validated) ? $nullableTrim($validated['introText']) : $profile->intro_text,
            'full_name' => array_key_exists('fullName', $validated) ? trim((string) $validated['fullName']) : $profile->full_name,
            'designation' => array_key_exists('designation', $validated) ? $nullableTrim($validated['designation']) : $profile->designation,
            'qualifications' => array_key_exists('qualifications', $validated) ? $nullableTrim($validated['qualifications']) : $profile->qualifications,
            'specializations' => array_key_exists('specializations', $validated) ? $nullableTrim($validated['specializations']) : $profile->specializations,
            'experience' => array_key_exists('experience', $validated) ? $nullableTrim($validated['experience']) : $profile->experience,
            'biography' => array_key_exists('biography', $validated) ? $nullableTrim($validated['biography']) : $profile->biography,
            'formulation_role' => array_key_exists('formulationRole', $validated) ? $nullableTrim($validated['formulationRole']) : $profile->formulation_role,
            'credentials' => array_key_exists('credentials', $validated) ? $nullableTrim($validated['credentials']) : $profile->credentials,
            'photo_path' => $newPhoto,
            'is_visible' => $this->hasAnyInputOrFile($request, ['isVisible'])
                ? $this->parseBool($request->input('isVisible'), $profile->is_visible)
                : $profile->is_visible,
        ]);

        if ($oldPhoto && $oldPhoto !== $newPhoto && $oldPhoto !== 'doctor/dr-amol-magadum.jpg') {
            $this->deleteUnusedBannerFiles([$oldPhoto]);
        }

        $this->logActivity($request, 'Doctor Profile Updated', "Updated profile for '{$profile->full_name}'");

        return response()->json(['data' => $profile->fresh()->toApiArray()]);
    }

    public function announcements(): JsonResponse
    {
        return response()->json(['data' => Announcement::orderBy('sort_order')->get()->map(fn (Announcement $a) => $a->toApiArray())->values()]);
    }

    public function announcementStore(Request $request): JsonResponse
    {
        $a = Announcement::create([
            'text' => $request->input('text'),
            'is_active' => (bool) $request->input('isActive', true),
            'sort_order' => (int) $request->input('sortOrder', 1),
        ]);

        return response()->json(['data' => $a->toApiArray()], 201);
    }

    public function announcementUpdate(Request $request, int $id): JsonResponse
    {
        $a = Announcement::findOrFail($id);
        $a->update([
            'text' => $request->input('text', $a->text),
            'is_active' => $request->input('isActive', $a->is_active),
            'sort_order' => $request->input('sortOrder', $a->sort_order),
        ]);

        return response()->json(['data' => $a->fresh()->toApiArray()]);
    }

    public function announcementDestroy(int $id): JsonResponse
    {
        Announcement::where('id', $id)->delete();

        return response()->json(null, 204);
    }

    public function sectionUpdate(Request $request, int $id): JsonResponse
    {
        $s = HomepageSection::findOrFail($id);
        $s->update([
            'title' => $request->input('title', $s->title),
            'subtitle' => $request->input('subtitle', $s->subtitle),
            'is_visible' => $request->input('isVisible', $s->is_visible),
            'sort_order' => $request->input('sortOrder', $s->sort_order),
            'data' => $request->input('data', $s->data),
        ]);

        return response()->json(['data' => $s->fresh()->toApiArray()]);
    }

    public function sectionReorder(Request $request): JsonResponse
    {
        foreach ((array) $request->input('ids', []) as $i => $id) {
            HomepageSection::where('id', (int) $id)->update(['sort_order' => $i + 1]);
        }

        return response()->json(['message' => 'Reordered']);
    }

    public function faqs(): JsonResponse
    {
        return response()->json(['data' => Faq::orderBy('sort_order')->get()->map(fn (Faq $f) => $f->toApiArray())->values()]);
    }

    public function faqStore(Request $request): JsonResponse
    {
        $f = Faq::create([
            'question' => $request->input('question'),
            'answer' => $request->input('answer'),
            'sort_order' => (int) $request->input('sortOrder', 1),
            'is_active' => (bool) $request->input('isActive', true),
        ]);

        return response()->json(['data' => $f->toApiArray()], 201);
    }

    public function faqUpdate(Request $request, int $id): JsonResponse
    {
        $f = Faq::findOrFail($id);
        $f->update([
            'question' => $request->input('question', $f->question),
            'answer' => $request->input('answer', $f->answer),
            'sort_order' => $request->input('sortOrder', $f->sort_order),
            'is_active' => $request->input('isActive', $f->is_active),
        ]);

        return response()->json(['data' => $f->fresh()->toApiArray()]);
    }

    public function faqDestroy(int $id): JsonResponse
    {
        Faq::where('id', $id)->delete();

        return response()->json(null, 204);
    }

    public function policies(): JsonResponse
    {
        return response()->json(['data' => PolicyPage::orderBy('id')->get()->map(fn (PolicyPage $p) => $p->toApiArray())->values()]);
    }

    public function policyUpdate(Request $request, string $slug): JsonResponse
    {
        $p = PolicyPage::where('slug', $slug)->firstOrFail();
        $p->update([
            'title' => $request->input('title', $p->title),
            'content' => $request->input('content', $p->content),
        ]);

        return response()->json(['data' => $p->fresh()->toApiArray()]);
    }

    public function brandUpdate(Request $request): JsonResponse
    {
        $s = SiteSetting::firstOrFail();
        $current = $s->brand_content ?? [];
        $s->update(['brand_content' => array_merge($current, $request->all())]);

        return response()->json(['data' => $s->fresh()->brand_content]);
    }

    public function customers(Request $request): JsonResponse
    {
        $query = Customer::with(['addresses', 'socialAccounts'])->orderByDesc('created_at');
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('name', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%")
                ->orWhere('phone', 'like', "%{$search}%");
        }
        $paginated = $query->paginate(max(1, min(100, (int) ($request->query('perPage') ?? 20))));

        return response()->json([
            'data' => collect($paginated->items())->map(fn (Customer $c) => $c->toApiArray())->values(),
            'meta' => [
                'currentPage' => $paginated->currentPage(),
                'lastPage' => $paginated->lastPage(),
                'perPage' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function customerShow(int $id): JsonResponse
    {
        $customer = Customer::with(['addresses', 'socialAccounts'])->find($id);
        if (! $customer) {
            return response()->json(['message' => 'Customer not found.'], 404);
        }

        return response()->json(['data' => $customer->toApiArray()]);
    }

    public function settingsUpdate(Request $request): JsonResponse
    {
        $s = SiteSetting::firstOrFail();
        $d = $request->all();
        $s->update([
            'business_name' => $d['businessName'] ?? $s->business_name,
            'business_email' => $d['businessEmail'] ?? $s->business_email,
            'business_phone' => $d['businessPhone'] ?? $s->business_phone,
            'business_address' => $d['businessAddress'] ?? $s->business_address,
            'logo_url' => $d['logoUrl'] ?? $s->logo_url,
            'shipping_charge_paise' => $d['shippingChargePaise'] ?? $s->shipping_charge_paise,
            'free_shipping_threshold_paise' => $d['freeShippingThresholdPaise'] ?? $s->free_shipping_threshold_paise,
            'cod_available' => $d['codAvailable'] ?? $s->cod_available,
            'cod_charge_paise' => $d['codChargePaise'] ?? $s->cod_charge_paise,
            'promo_text' => $d['promoText'] ?? $s->promo_text,
            'announcement_enabled' => $d['announcementEnabled'] ?? $s->announcement_enabled,
            'cms_config' => array_key_exists('cmsConfig', $d) ? $d['cmsConfig'] : $s->cms_config,
        ]);

        Cache::forget('site_settings:shipping');

        return response()->json(['data' => $s->fresh()->toApiArray()]);
    }

    public function whatsappConfig(): JsonResponse
    {
        /** @var WhatsAppCloudService $wa */
        $wa = app(WhatsAppCloudService::class);
        $cfg = $wa->runtimeConfig();

        return response()->json([
            'data' => [
                'enabled' => $cfg['enabled'],
                'adminPhone' => $cfg['adminPhone'],
                'sendCustomerUpdates' => $cfg['sendCustomerUpdates'],
                'templateLanguage' => $cfg['templateLanguage'],
                'adminOrderTemplate' => $cfg['adminOrderTemplate'],
                'customerStatusTemplate' => $cfg['customerStatusTemplate'],
                'apiConfigured' => $cfg['accessToken'] !== '' && $cfg['phoneNumberId'] !== '',
                'verifyTokenConfigured' => $cfg['verifyToken'] !== '',
                'appSecretConfigured' => $cfg['appSecret'] !== '',
                'apiVersion' => $cfg['apiVersion'],
                'phoneNumberIdMasked' => $cfg['phoneNumberId'] !== ''
                    ? str_repeat('•', max(0, strlen($cfg['phoneNumberId']) - 4)).substr($cfg['phoneNumberId'], -4)
                    : '',
            ],
        ]);
    }

    public function whatsappConfigUpdate(Request $request): JsonResponse
    {
        $v = $request->validate([
            'enabled' => ['sometimes', 'boolean'],
            'adminPhone' => ['nullable', 'string', 'max:24'],
            'sendCustomerUpdates' => ['sometimes', 'boolean'],
            'templateLanguage' => ['nullable', 'string', 'max:20'],
            'adminOrderTemplate' => ['nullable', 'string', 'max:120'],
            'customerStatusTemplate' => ['nullable', 'string', 'max:120'],
        ]);

        $adminPhoneNormalized = ! empty($v['adminPhone'])
            ? WhatsAppCloudService::normalizePhone($v['adminPhone'])
            : '';
        if (! empty($v['adminPhone']) && $adminPhoneNormalized === '') {
            throw ValidationException::withMessages([
                'adminPhone' => ['Enter a valid 10-digit Indian mobile number or international digits (10–15 digits).'],
            ]);
        }

        $s = SiteSetting::firstOrFail();
        $existing = is_array($s->whatsapp_config) ? $s->whatsapp_config : [];
        $merged = array_merge($existing, [
            'enabled' => $v['enabled'] ?? ($existing['enabled'] ?? false),
            'adminPhone' => $adminPhoneNormalized !== '' ? $adminPhoneNormalized : ($existing['adminPhone'] ?? ''),
            'sendCustomerUpdates' => $v['sendCustomerUpdates'] ?? ($existing['sendCustomerUpdates'] ?? true),
            'templateLanguage' => trim((string) ($v['templateLanguage'] ?? ($existing['templateLanguage'] ?? 'en'))) ?: 'en',
            'adminOrderTemplate' => trim((string) ($v['adminOrderTemplate'] ?? ($existing['adminOrderTemplate'] ?? ''))),
            'customerStatusTemplate' => trim((string) ($v['customerStatusTemplate'] ?? ($existing['customerStatusTemplate'] ?? ''))),
        ]);

        $s->update(['whatsapp_config' => $merged]);
        $this->logActivity($request, 'WhatsApp Settings Updated', 'Updated non-secret WhatsApp routing and templates.');

        return $this->whatsappConfig();
    }

    public function whatsappLogs(Request $request): JsonResponse
    {
        $limit = max(1, min(100, (int) $request->query('limit', 40)));
        $rows = WhatsAppMessageLog::orderByDesc('id')->limit($limit)->get();

        return response()->json([
            'data' => $rows->map(fn (WhatsAppMessageLog $l) => $l->toApiArray())->values(),
        ]);
    }

    public function mediaUpload(Request $request): JsonResponse
    {
        $request->validate([
            'folder' => ['nullable', 'string', 'in:banners,products,categories,brand,certificates,doctor,botanicals,uploads'],
            'target' => ['nullable', 'string', 'in:desktop,mobile,poster'],
            'placement' => ['nullable', 'string', 'in:banner_1,banner_2'],
            'targetWidth' => ['nullable', 'numeric', 'min:50', 'max:10000'],
            'targetHeight' => ['nullable', 'numeric', 'min:50', 'max:10000'],
        ]);

        // Inspect uploaded file error codes directly before Laravel's generic 'file' validation rule
        // so clients receive the exact PHP/server reason instead of "The file failed to upload."
        $file = $request->file('file');
        if (! $file instanceof UploadedFile) {
            $rawErr = $_FILES['file']['error'] ?? null;
            if (is_int($rawErr) && $rawErr !== UPLOAD_ERR_OK) {
                throw ValidationException::withMessages(['file' => [$this->describeUploadErrorCode($rawErr)]]);
            }

            throw ValidationException::withMessages([
                'file' => ['No file was received by the upload endpoint. Please select an image, PDF, or video file and retry.'],
            ]);
        }

        if (! $file->isValid()) {
            throw ValidationException::withMessages(['file' => [$this->describeUploadErrorCode($file->getError())]]);
        }

        $folder = (string) $request->input('folder', 'uploads');
        $target = $request->input('target');
        $placement = (string) ($request->input('placement') ?: 'banner_1');

        $mime = strtolower((string) $file->getMimeType());
        $ext = strtolower($file->getClientOriginalExtension());
        $isVideo = str_starts_with($mime, 'video/') || in_array($ext, ['mp4', 'webm', 'mov'], true);
        $isPdf = $mime === 'application/pdf' || $ext === 'pdf';

        $targetWidth = $request->input('targetWidth') !== null ? (int) round((float) $request->input('targetWidth')) : null;
        $targetHeight = $request->input('targetHeight') !== null ? (int) round((float) $request->input('targetHeight')) : null;

        if ($isVideo) {
            $meta = $this->validateSafeVideoUpload($file);
            $warning = null;
        } elseif ($isPdf) {
            $meta = $this->validateSafePdfUpload($file, 'file');
            $warning = null;
        } else {
            $maxMb = ($folder === 'products' && in_array($target, ['desktop', 'mobile'], true)) ? 5 : 10;
            $meta = $this->validateSafeImageUpload($file, 'file', $maxMb);
            $warning = $this->buildBannerDimensionWarning(
                $meta['width'],
                $meta['height'],
                $target,
                $targetWidth,
                $targetHeight,
                $folder === 'banners',
            );
        }

        $safeFolder = in_array($folder, ['banners', 'products', 'categories', 'brand', 'certificates', 'doctor', 'botanicals', 'uploads'], true) ? $folder : 'uploads';

        try {
            $disk = Storage::disk('public');
            if (! $disk->exists($safeFolder)) {
                $disk->makeDirectory($safeFolder);
            }
            $folderAbs = $disk->path($safeFolder);
            if (! is_dir($folderAbs) || ! is_writable($folderAbs)) {
                Log::error('Upload destination directory is not writable.', ['path' => $folderAbs]);

                return response()->json([
                    'message' => "Server storage folder \"storage/app/public/{$safeFolder}\" is not writable. Please check directory permissions.",
                ], 500);
            }

            $path = $disk->putFile($safeFolder, $file);
            if (! is_string($path) || $path === '') {
                Log::error('Storage::putFile returned empty path.', ['folder' => $safeFolder, 'original' => $file->getClientOriginalName()]);

                return response()->json([
                    'message' => 'Failed to save uploaded file to public storage disk. Please verify free disk space and permissions.',
                ], 500);
            }
        } catch (\Throwable $e) {
            Log::error('Media upload failed during storage write.', [
                'folder' => $safeFolder,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'message' => 'Failed to store uploaded file: '.$e->getMessage(),
            ], 500);
        }

        $url = Banner::resolveMediaUrl($path);

        return response()->json([
            'data' => [
                'path' => $path,
                'url' => $url,
                'width' => $meta['width'] ?? null,
                'height' => $meta['height'] ?? null,
                'mimeType' => $meta['mime'],
                'sizeBytes' => $meta['sizeBytes'],
                'dimensionWarning' => $warning,
            ],
        ], 201);
    }

    public function mediaDelete(Request $request): JsonResponse
    {
        $raw = (string) $request->input('url', '');
        if ($raw === '') {
            return response()->json(null, 204);
        }

        try {
            $normalized = Banner::normalizeStoredPath($raw, 'url');
        } catch (ValidationException) {
            return response()->json(null, 204);
        }

        if ($normalized && Banner::isManagedPublicStoragePath($normalized)) {
            $this->deleteUnusedBannerFiles([$normalized]);
        }

        return response()->json(null, 204);
    }

    private function parseBool(mixed $value, bool $default = true): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_string($value)) {
            $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

            return $parsed ?? $default;
        }
        if (is_int($value)) {
            return $value !== 0;
        }

        return $default;
    }

    private function hasAnyInputOrFile(Request $request, array $keys): bool
    {
        foreach ($keys as $k) {
            if ($request->hasFile($k) || $request->exists($k)) {
                return true;
            }
        }

        return false;
    }

    private function resolveBannerMediaField(
        Request $request,
        array $keys,
        bool $isImage,
        ?string $target,
        array &$warnings
    ): ?string {
        foreach ($keys as $key) {
            if ($request->hasFile($key)) {
                /** @var UploadedFile $file */
                $file = $request->file($key);
                if ($isImage) {
                    $meta = $this->validateSafeImageUpload($file, $key);
                    $warn = $this->buildBannerDimensionWarning($meta['width'], $meta['height'], $target);
                    if ($warn !== null) {
                        $warnings[$target ?? $key] = $warn;
                    }
                } else {
                    $this->validateSafeVideoUpload($file, $key);
                }

                return Storage::disk('public')->putFile('banners', $file);
            }
        }

        foreach ($keys as $key) {
            if ($request->exists($key)) {
                $val = $request->input($key);
                if ($val === null || $val === '') {
                    return null;
                }

                return Banner::normalizeStoredPath((string) $val, $key);
            }
        }

        return null;
    }

    private function describeUploadErrorCode(int $errorCode): string
    {
        $maxUpload = ini_get('upload_max_filesize') ?: 'unknown';
        $maxPost = ini_get('post_max_size') ?: 'unknown';

        return match ($errorCode) {
            UPLOAD_ERR_INI_SIZE => "Upload failed: file exceeds the PHP server upload_max_filesize limit ({$maxUpload}).",
            UPLOAD_ERR_FORM_SIZE => "Upload failed: file exceeds the form size limit (post_max_size={$maxPost}).",
            UPLOAD_ERR_PARTIAL => 'Upload failed: the file was only partially uploaded. Check your connection and retry.',
            UPLOAD_ERR_NO_FILE => 'Upload failed: no file was selected or received.',
            UPLOAD_ERR_NO_TMP_DIR => 'Server upload failed: temporary upload folder (upload_tmp_dir) is missing on the server.',
            UPLOAD_ERR_CANT_WRITE => 'Server upload failed: could not write uploaded file to temporary disk storage.',
            UPLOAD_ERR_EXTENSION => 'Server upload failed: a PHP extension blocked the file upload.',
            default => "Upload failed with PHP error code {$errorCode}.",
        };
    }

    private function validateSafeImageUpload(UploadedFile $file, string $field = 'file', int $maxMb = 10): array
    {
        if (! $file->isValid()) {
            throw ValidationException::withMessages([$field => [$this->describeUploadErrorCode($file->getError())]]);
        }

        if ($file->getSize() > $maxMb * 1024 * 1024) {
            throw ValidationException::withMessages([$field => ["Image file size must not exceed {$maxMb} MB."]]);
        }

        $ext = strtolower($file->getClientOriginalExtension());
        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
            throw ValidationException::withMessages([$field => ['Only PNG, JPG, JPEG, and WebP images are accepted.']]);
        }

        $realPath = $file->getRealPath();
        $head = $realPath ? (string) @file_get_contents($realPath, false, null, 0, 512) : '';
        $trimmedHead = strtolower(ltrim($head));
        if (
            str_starts_with($trimmedHead, '<?php') ||
            str_starts_with($trimmedHead, '<?=') ||
            str_starts_with($trimmedHead, '<script') ||
            str_starts_with($trimmedHead, '<html') ||
            str_starts_with($trimmedHead, '<!doctype') ||
            str_starts_with($trimmedHead, '<svg') ||
            str_starts_with($head, "\x7fELF") ||
            str_starts_with($head, 'MZ')
        ) {
            throw ValidationException::withMessages([$field => ['Unsafe executable, HTML, PHP, SVG, or script content rejected.']]);
        }

        $info = $realPath ? @getimagesize($realPath) : false;
        if (! is_array($info) || empty($info[0]) || empty($info[1]) || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw ValidationException::withMessages([$field => ['File failed image header & dimension verification. Please upload a valid PNG, JPEG, or WebP file.']]);
        }

        $mime = strtolower((string) ($info['mime'] ?? $file->getMimeType()));
        if ($mime === 'image/x-png') {
            $mime = 'image/png';
        } elseif ($mime === 'image/pjpeg') {
            $mime = 'image/jpeg';
        }
        if (! in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            throw ValidationException::withMessages([$field => ["Unsupported image MIME type ({$mime})."]]);
        }

        return [
            'width' => (int) $info[0],
            'height' => (int) $info[1],
            'mime' => $mime,
            'sizeBytes' => (int) $file->getSize(),
        ];
    }

    private function validateSafePdfUpload(UploadedFile $file, string $field = 'file'): array
    {
        if (! $file->isValid()) {
            throw ValidationException::withMessages([$field => [$this->describeUploadErrorCode($file->getError())]]);
        }

        if ($file->getSize() > 10 * 1024 * 1024) {
            throw ValidationException::withMessages([$field => ['PDF file size must not exceed 10 MB.']]);
        }

        $ext = strtolower($file->getClientOriginalExtension());
        $mime = strtolower((string) $file->getMimeType());
        if ($ext !== 'pdf' || ! in_array($mime, ['application/pdf', 'application/x-pdf', 'application/octet-stream'], true)) {
            throw ValidationException::withMessages([$field => ['Only valid PDF documents up to 10 MB are accepted.']]);
        }

        $realPath = $file->getRealPath();
        $head = $realPath ? (string) @file_get_contents($realPath, false, null, 0, 1024) : '';
        if (! str_starts_with($head, '%PDF-')) {
            throw ValidationException::withMessages([$field => ['Uploaded file failed PDF signature verification.']]);
        }

        $lowerHead = strtolower($head);
        if (str_contains($lowerHead, '<?php') || str_contains($lowerHead, '<script')) {
            throw ValidationException::withMessages([$field => ['Unsafe script content rejected from PDF upload.']]);
        }

        return [
            'mime' => 'application/pdf',
            'sizeBytes' => (int) $file->getSize(),
        ];
    }

    private function validateSafeVideoUpload(UploadedFile $file, string $field = 'file'): array
    {
        if (! $file->isValid()) {
            throw ValidationException::withMessages([$field => [$this->describeUploadErrorCode($file->getError())]]);
        }

        if ($file->getSize() > 30 * 1024 * 1024) {
            throw ValidationException::withMessages([$field => ['Video file size must not exceed 30 MB.']]);
        }

        $ext = strtolower($file->getClientOriginalExtension());
        $mime = strtolower((string) $file->getMimeType());
        if (! in_array($ext, ['mp4', 'webm', 'mov'], true) || ! in_array($mime, ['video/mp4', 'video/webm', 'video/quicktime'], true)) {
            throw ValidationException::withMessages([$field => ['Only MP4, WebM, and MOV video files up to 30 MB are accepted.']]);
        }

        return [
            'mime' => $mime,
            'sizeBytes' => (int) $file->getSize(),
        ];
    }

    private function resolveOptionalStoredPath(mixed $value, string $fieldName): ?string
    {
        $raw = trim((string) ($value ?? ''));
        if ($raw === '') {
            return null;
        }

        return Banner::normalizeStoredPath($raw, $fieldName);
    }

    private function hasProductCardKey(array $data, string ...$keys): bool
    {
        foreach ($keys as $key) {
            if (array_key_exists($key, $data)) {
                return true;
            }
        }

        return false;
    }

    private function resolveProductCardInput(array $data, string ...$keys): ?string
    {
        foreach ($keys as $key) {
            if (array_key_exists($key, $data)) {
                return $this->resolveOptionalStoredPath($data[$key], $key);
            }
        }

        return null;
    }

    private function buildBannerDimensionWarning(
        int $width,
        int $height,
        ?string $target,
        ?int $targetWidth = null,
        ?int $targetHeight = null,
        bool $strictBannerOrientation = true
    ): ?string {
        if ($target === null || $height <= 0 || $width <= 0) {
            return null;
        }

        $ratio = $width / $height;

        // When frontend passes live-detected container dimensions, compare strictly against them (zero hardcoding).
        if ($targetWidth !== null && $targetHeight !== null && $targetWidth > 0 && $targetHeight > 0) {
            $expectedRatio = $targetWidth / $targetHeight;
            $diff = abs($ratio - $expectedRatio) / $expectedRatio;
            if ($width < ($targetWidth * 0.55) || $height < ($targetHeight * 0.55)) {
                return sprintf(
                    'Uploaded image is %d×%d px (aspect %.2f:1), below detected container target %d×%d px (%.2f:1).',
                    $width,
                    $height,
                    $ratio,
                    $targetWidth,
                    $targetHeight,
                    $expectedRatio
                );
            }
            if ($diff > 0.14) {
                return sprintf(
                    'Aspect ratio mismatch: uploaded image is %d×%d px (%.2f:1), while the detected %s container is %d×%d px (%.2f:1).',
                    $width,
                    $height,
                    $ratio,
                    $target,
                    $targetWidth,
                    $targetHeight,
                    $expectedRatio
                );
            }

            return null;
        }

        // Generic orientation guard only when direct API upload for banners omits detected container dimensions
        if ($strictBannerOrientation && ($target === 'desktop' || $target === 'poster') && $ratio < 1.35) {
            return sprintf(
                'Desktop image is %d×%d px (aspect %.2f:1), which is too narrow/square for a widescreen desktop banner container.',
                $width,
                $height,
                $ratio
            );
        }

        return null;
    }

    private function deleteUnusedBannerFiles(array $candidatePaths): void
    {
        $checked = [];
        foreach ($candidatePaths as $raw) {
            $normalized = ltrim(Str::after((string) $raw, '/storage/'), '/');
            if ($normalized === '' || isset($checked[$normalized]) || ! Banner::isManagedPublicStoragePath($normalized)) {
                continue;
            }
            $checked[$normalized] = true;
            $withPrefix = '/storage/'.$normalized;

            $stillInBanners = Banner::query()
                ->where(function ($q) use ($normalized, $withPrefix) {
                    $q->whereIn('desktop_image', [$normalized, $withPrefix])
                        ->orWhereIn('mobile_image', [$normalized, $withPrefix])
                        ->orWhereIn('desktop_backup_image', [$normalized, $withPrefix])
                        ->orWhereIn('mobile_backup_image', [$normalized, $withPrefix])
                        ->orWhereIn('poster_image', [$normalized, $withPrefix])
                        ->orWhereIn('video_url', [$normalized, $withPrefix]);
                })
                ->exists();

            $stillInReviews = ReviewMedia::query()
                ->whereIn('file_path', [$normalized, $withPrefix])
                ->orWhereIn('thumbnail_path', [$normalized, $withPrefix])
                ->exists();

            $stillInCertificates = Certificate::query()
                ->whereIn('image_path', [$normalized, $withPrefix])
                ->orWhereIn('pdf_path', [$normalized, $withPrefix])
                ->exists();

            $stillInDoctor = DoctorProfile::query()
                ->whereIn('photo_path', [$normalized, $withPrefix])
                ->exists();

            $stillInProducts = Product::query()
                ->where(function ($q) use ($normalized, $withPrefix) {
                    $q->whereIn('desktop_card_image', [$normalized, $withPrefix])
                        ->orWhereIn('mobile_card_image', [$normalized, $withPrefix])
                        ->orWhereIn('certificate_file_path', [$normalized, $withPrefix])
                        ->orWhereIn('video_url', [$normalized, $withPrefix]);
                })
                ->exists();

            if (! $stillInProducts) {
                $stillInProducts = Product::query()
                    ->get(['images', 'media_items'])
                    ->contains(function (Product $p) use ($normalized, $withPrefix): bool {
                        foreach ((array) ($p->images ?? []) as $img) {
                            if ($img === $normalized || $img === $withPrefix) {
                                return true;
                            }
                        }
                        foreach ((array) ($p->media_items ?? []) as $item) {
                            $url = is_array($item) ? (string) ($item['url'] ?? '') : '';
                            if ($url === $normalized || $url === $withPrefix) {
                                return true;
                            }
                        }

                        return false;
                    });
            }

            if (! $stillInBanners && ! $stillInReviews && ! $stillInCertificates && ! $stillInDoctor && ! $stillInProducts) {
                Storage::disk('public')->delete($normalized);
            }
        }
    }
}
