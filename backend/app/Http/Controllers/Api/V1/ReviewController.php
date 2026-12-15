<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use App\Models\Review;
use App\Models\ReviewMedia;
use App\Services\ProfanityFilterService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class ReviewController extends Controller
{
    public function __construct(
        protected ProfanityFilterService $profanityFilter
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = Review::with(['media', 'customer'])
            ->where('status', 'approved');

        $productId = $request->query('productId') ?? $request->query('product_id');
        if ($productId) {
            $query->where('product_id', (int) $productId);
        }

        if ($request->boolean('featuredOnly') || $request->boolean('featured_only')) {
            $query->where('is_featured', true);
        }

        $statsQuery = clone $query;
        $totalReviews = $statsQuery->count();
        $averageRating = $totalReviews > 0 ? round((float) $statsQuery->avg('rating'), 1) : 0.0;

        $ratingDistribution = [
            5 => (clone $query)->where('rating', 5)->count(),
            4 => (clone $query)->where('rating', 4)->count(),
            3 => (clone $query)->where('rating', 3)->count(),
            2 => (clone $query)->where('rating', 2)->count(),
            1 => (clone $query)->where('rating', 1)->count(),
        ];

        $query->orderByDesc('is_pinned')
            ->orderByDesc('is_featured')
            ->orderBy('sort_order')
            ->orderByDesc('created_at');

        $perPage = max(1, min(50, (int) ($request->query('perPage') ?? $request->query('per_page') ?? 12)));
        $paginated = $query->paginate($perPage);

        return response()->json([
            'data' => collect($paginated->items())->map(fn (Review $r) => $r->toApiArray())->values(),
            'stats' => [
                'averageRating' => $averageRating,
                'totalReviews' => $totalReviews,
                'ratingDistribution' => $ratingDistribution,
            ],
            'meta' => [
                'currentPage' => $paginated->currentPage(),
                'lastPage' => $paginated->lastPage(),
                'perPage' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    private function resolveAuthenticatedCustomer(Request $request): ?Customer
    {
        $guardUser = Auth::guard('web')->user();
        if ($guardUser instanceof Customer) {
            return $guardUser;
        }

        $reqUser = $request->user();

        return $reqUser instanceof Customer ? $reqUser : null;
    }

    public function eligibility(Request $request): JsonResponse
    {
        $customer = $this->resolveAuthenticatedCustomer($request);
        if (! $customer) {
            return response()->json([
                'data' => [
                    'authenticated' => false,
                    'eligible' => false,
                    'reason' => 'login_required',
                    'eligibleOrderId' => null,
                ],
            ]);
        }

        $product = $this->resolveTargetProduct($request->query('productId') ?? $request->query('product_id'));
        if (! $product) {
            return response()->json([
                'data' => [
                    'authenticated' => true,
                    'eligible' => false,
                    'reason' => 'product_not_found',
                    'eligibleOrderId' => null,
                ],
            ]);
        }

        $deliveredOrders = $this->findDeliveredOrdersForProduct($customer->id, $product->id);
        if ($deliveredOrders->isEmpty()) {
            return response()->json([
                'data' => [
                    'authenticated' => true,
                    'eligible' => false,
                    'reason' => 'purchase_required',
                    'productId' => (string) $product->id,
                    'eligibleOrderId' => null,
                ],
            ]);
        }

        $reviewedOrderIds = Review::where('customer_id', $customer->id)
            ->where('product_id', $product->id)
            ->whereNotNull('order_id')
            ->where('status', '!=', 'rejected')
            ->pluck('order_id')
            ->all();

        $unreviewedOrder = $deliveredOrders->first(
            fn (Order $o) => ! in_array($o->id, $reviewedOrderIds, true)
        );

        if (! $unreviewedOrder) {
            return response()->json([
                'data' => [
                    'authenticated' => true,
                    'eligible' => false,
                    'reason' => 'already_reviewed',
                    'productId' => (string) $product->id,
                    'eligibleOrderId' => null,
                ],
            ]);
        }

        return response()->json([
            'data' => [
                'authenticated' => true,
                'eligible' => true,
                'reason' => 'eligible',
                'productId' => (string) $product->id,
                'eligibleOrderId' => (string) $unreviewedOrder->id,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $customer = $this->resolveAuthenticatedCustomer($request);
        if (! $customer) {
            return response()->json([
                'message' => 'Authentication required. Please sign in to submit a review.',
            ], 401);
        }

        $validated = $request->validate([
            'productId' => 'nullable|integer|exists:products,id',
            'product_id' => 'nullable|integer|exists:products,id',
            'orderId' => 'nullable|integer|exists:orders,id',
            'order_id' => 'nullable|integer|exists:orders,id',
            'displayName' => 'nullable|string|min:2|max:120',
            'display_name' => 'nullable|string|min:2|max:120',
            'rating' => 'required|integer|min:1|max:5',
            'title' => 'required|string|min:3|max:191',
            'body' => 'required|string|min:10|max:2000',
            'media' => 'nullable|array|max:3',
            'media.*' => 'file|mimes:jpeg,jpg,png,webp,mp4|max:20480',
        ]);

        $rawProductId = $validated['productId'] ?? $validated['product_id'] ?? null;
        $product = $this->resolveTargetProduct($rawProductId);
        if (! $product) {
            return response()->json([
                'message' => 'Product not found or unavailable for review.',
            ], 404);
        }

        $requestedOrderId = $validated['orderId'] ?? $validated['order_id'] ?? null;
        $deliveredOrders = $this->findDeliveredOrdersForProduct($customer->id, $product->id);

        if ($requestedOrderId !== null) {
            $matchingDelivered = $deliveredOrders->firstWhere('id', (int) $requestedOrderId);
            if (! $matchingDelivered) {
                return response()->json([
                    'message' => 'Verified purchase required: Only customers who have received a delivered order containing this product can submit a review.',
                ], 403);
            }

            $alreadyReviewed = Review::where('customer_id', $customer->id)
                ->where('product_id', $product->id)
                ->where('order_id', $matchingDelivered->id)
                ->where('status', '!=', 'rejected')
                ->exists();

            if ($alreadyReviewed) {
                return response()->json([
                    'message' => 'You have already submitted a review for this product and order.',
                ], 422);
            }

            $qualifyingOrder = $matchingDelivered;
        } else {
            if ($deliveredOrders->isEmpty()) {
                return response()->json([
                    'message' => 'Verified purchase required: Only customers who have received a delivered order containing this product can submit a review.',
                ], 403);
            }

            $reviewedOrderIds = Review::where('customer_id', $customer->id)
                ->where('product_id', $product->id)
                ->whereNotNull('order_id')
                ->where('status', '!=', 'rejected')
                ->pluck('order_id')
                ->all();

            $qualifyingOrder = $deliveredOrders->first(
                fn (Order $o) => ! in_array($o->id, $reviewedOrderIds, true)
            );

            if (! $qualifyingOrder) {
                return response()->json([
                    'message' => 'You have already submitted a review for your delivered order of this product.',
                ], 422);
            }
        }

        $displayName = trim((string) ($validated['displayName'] ?? $validated['display_name'] ?? $customer->name));
        if (mb_strlen($displayName) < 2) {
            $displayName = $customer->name;
        }
        $title = trim((string) $validated['title']);
        $body = trim((string) $validated['body']);
        $rating = (int) $validated['rating'];

        // Server-side profanity moderation after verified purchase check
        $badWords = $this->profanityFilter->findProfanities($displayName, $title, $body);
        if (! empty($badWords)) {
            Review::create([
                'customer_id' => $customer->id,
                'product_id' => $product->id,
                'order_id' => $qualifyingOrder->id,
                'display_name' => $displayName,
                'rating' => $rating,
                'title' => $title,
                'body' => $body,
                'status' => 'rejected',
                'is_verified_purchase' => true,
                'admin_notes' => 'Automated filter blocked submission. Detected words: ' . implode(', ', $badWords),
            ]);

            return response()->json([
                'message' => 'Your review contains inappropriate language. Please revise your feedback to keep our community respectful.',
                'errors' => ['body' => ['Inappropriate language detected. Please edit your submission.']],
            ], 422);
        }

        $review = Review::create([
            'customer_id' => $customer->id,
            'product_id' => $product->id,
            'order_id' => $qualifyingOrder->id,
            'display_name' => $displayName,
            'rating' => $rating,
            'title' => $title,
            'body' => $body,
            'status' => 'pending',
            'is_verified_purchase' => true,
            'sort_order' => 0,
        ]);

        if ($request->hasFile('media')) {
            foreach ($request->file('media') as $file) {
                if (! $file->isValid()) {
                    continue;
                }

                $extension = strtolower($file->getClientOriginalExtension());
                $isVideo = in_array($extension, ['mp4', 'mov', 'webm'], true);
                $path = $file->store('reviews', 'public');
                $publicUrl = '/storage/' . $path;

                ReviewMedia::create([
                    'review_id' => $review->id,
                    'media_type' => $isVideo ? 'video' : 'image',
                    'file_path' => $publicUrl,
                    'thumbnail_path' => $publicUrl,
                    'caption' => '',
                ]);
            }
        }

        return response()->json([
            'message' => 'Thank you for your feedback! Your verified purchase review has been submitted and is awaiting administrator verification.',
            'data' => $review->fresh(['media', 'customer'])->toApiArray(),
        ], 201);
    }

    private function resolveTargetProduct(mixed $productId): ?Product
    {
        if ($productId !== null && $productId !== '') {
            return Product::where('id', (int) $productId)
                ->where('status', 'published')
                ->where('name', 'not like', '%[Demo Placeholder]%')
                ->first();
        }

        return Product::where('status', 'published')
            ->where('name', 'not like', '%[Demo Placeholder]%')
            ->orderBy('id')
            ->first();
    }

    private function findDeliveredOrdersForProduct(int $customerId, int $productId)
    {
        return Order::query()
            ->where('customer_id', $customerId)
            ->where('fulfillment_status', 'delivered')
            ->whereNotIn('payment_status', ['failed', 'refunded'])
            ->whereHas('items', function ($q) use ($productId): void {
                $q->where('product_id', $productId);
            })
            ->orderByDesc('created_at')
            ->get();
    }
}
