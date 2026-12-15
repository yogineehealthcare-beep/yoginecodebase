<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\SendWhatsAppNotificationJob;
use App\Models\Cart;
use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderCancellationRequest;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SiteSetting;
use App\Services\CartCalculator;
use App\Services\OrderLifecycleService;
use App\Services\RazorpayGateway;
use App\Services\ShippingService;
use App\Services\WhatsAppCloudService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class OrderController extends Controller
{
    public function __construct(
        protected RazorpayGateway $gateway,
        protected ShippingService $shipping,
        protected OrderLifecycleService $lifecycle,
        protected WhatsAppCloudService $whatsapp,
    ) {}

    public function myOrders(Request $request): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();

        $orders = Order::with(['items', 'cancellationRequest'])
            ->confirmed()
            ->where('customer_id', $customer->id)
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'data' => $orders->map(fn (Order $o) => $o->toApiArray())->values(),
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();

        $order = Order::with(['items', 'cancellationRequest'])->find($id);
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if ((int) $order->customer_id !== (int) $customer->id) {
            return response()->json(['message' => 'Forbidden. You cannot view another customer\'s order.'], 403);
        }

        return response()->json(['data' => $order->toApiArray()]);
    }

    /**
     * Authoritative checkout price & DTDC shipping preview for both Cart and Buy Now flows.
     */
    public function previewCheckout(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.productId' => ['required'],
            'items.*.variantId' => ['nullable'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
            'pinCode' => ['nullable', 'string', 'max:12'],
            'state' => ['nullable', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:120'],
            'couponCode' => ['nullable', 'string', 'max:60'],
            'paymentMethod' => ['nullable', 'in:razorpay,cod'],
        ]);

        $settings = SiteSetting::first();
        $preparedItems = [];
        $subtotalPaise = 0;
        $mrpTotalPaise = 0;
        $errors = [];

        foreach ($validated['items'] as $line) {
            $product = Product::find((int) $line['productId']);
            if (! $product || $product->status !== 'published') {
                $errors[] = 'One of the selected products is no longer available.';
                continue;
            }

            $variant = null;
            if (! empty($line['variantId'])) {
                $variant = ProductVariant::where('id', (int) $line['variantId'])
                    ->where('product_id', $product->id)
                    ->first();
            }

            $qty = (int) $line['quantity'];
            $available = $variant ? $variant->stock : $product->stock;
            if ($available < $qty) {
                $errors[] = "Only {$available} unit(s) available for {$product->name}.";
            }

            $pricePaise = $variant ? (int) $variant->price_paise : (int) $product->price_paise;
            $mrpPaise = $variant ? (int) $variant->mrp_paise : (int) $product->mrp_paise;

            $subtotalPaise += $pricePaise * $qty;
            $mrpTotalPaise += max($pricePaise, $mrpPaise) * $qty;

            $preparedItems[] = [
                'productId' => (string) $product->id,
                'variantId' => $variant ? (string) $variant->id : null,
                'productName' => $product->name,
                'variantName' => $variant?->name,
                'quantity' => $qty,
                'pricePaise' => $pricePaise,
                'mrpPaise' => $mrpPaise,
                'stock' => (int) $available,
                'weightGrams' => $variant?->weight_grams ?? $product->weight_grams,
                'image' => $product->images[0] ?? '',
            ];
        }

        $couponDiscountPaise = 0;
        $appliedCoupon = null;
        $couponMessage = null;
        if (! empty($validated['couponCode'])) {
            $check = CartCalculator::validateCoupon($validated['couponCode'], $subtotalPaise, $preparedItems);
            if ($check['valid']) {
                $couponDiscountPaise = (int) $check['discount'];
                $appliedCoupon = strtoupper(trim((string) $validated['couponCode']));
            } else {
                $couponMessage = $check['message'];
            }
        }

        $cleanPin = preg_replace('/\D+/', '', (string) ($validated['pinCode'] ?? '')) ?? '';
        $hasValidPin = strlen($cleanPin) === 6 && preg_match('/^[1-9]\d{5}$/', $cleanPin) === 1;
        $shippingQuote = $hasValidPin
            ? $this->shipping->calculateForDestination(
                $cleanPin,
                $validated['state'] ?? null,
                $validated['city'] ?? null,
                $subtotalPaise,
            )
            : null;

        $shippingPaise = $shippingQuote ? (int) $shippingQuote['shippingPaise'] : 0;
        $paymentMethod = $validated['paymentMethod'] ?? 'razorpay';
        $codChargePaise = $paymentMethod === 'cod' ? (int) ($settings?->cod_charge_paise ?? 0) : 0;
        $totalPaise = max(0, $subtotalPaise - $couponDiscountPaise + $shippingPaise + $codChargePaise);

        return response()->json([
            'data' => [
                'valid' => count($errors) === 0 && count($preparedItems) > 0,
                'errors' => $errors,
                'items' => $preparedItems,
                'subtotalPaise' => $subtotalPaise,
                'mrpTotalPaise' => $mrpTotalPaise,
                'couponCode' => $appliedCoupon,
                'couponDiscountPaise' => $couponDiscountPaise,
                'couponMessage' => $couponMessage,
                'shippingQuote' => $shippingQuote,
                'shippingPaise' => $shippingPaise,
                'codChargePaise' => $codChargePaise,
                'totalPaise' => $totalPaise,
            ],
        ]);
    }

    public function create(Request $request): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.productId' => ['required'],
            'items.*.variantId' => ['nullable'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
            'shippingAddress' => ['required', 'array'],
            'shippingAddress.label' => ['nullable', 'string', 'max:60'],
            'shippingAddress.addressType' => ['nullable', 'in:home,office,other'],
            'shippingAddress.name' => ['required', 'string', 'min:2', 'max:120'],
            'shippingAddress.phone' => ['required', 'string', 'regex:/^[6-9]\d{9}$/'],
            'shippingAddress.email' => ['nullable', 'email', 'max:191'],
            'shippingAddress.houseNumber' => ['required', 'string', 'max:120'],
            'shippingAddress.street' => ['required', 'string', 'max:191'],
            'shippingAddress.area' => ['required', 'string', 'max:191'],
            'shippingAddress.landmark' => ['nullable', 'string', 'max:191'],
            'shippingAddress.city' => ['required', 'string', 'max:120'],
            'shippingAddress.state' => ['required', 'string', 'max:120'],
            'shippingAddress.pinCode' => ['required', 'string', 'regex:/^\d{6}$/'],
            'paymentMethod' => ['required', 'in:razorpay,cod'],
            'couponCode' => ['nullable', 'string', 'max:60'],
            'checkoutSource' => ['nullable', 'in:cart,buy_now'],
            'whatsappOptIn' => ['sometimes', 'boolean'],
            'whatsappPhone' => ['nullable', 'string', 'max:20'],
        ]);

        if (empty($customer->phone)) {
            $customer->phone = $validated['shippingAddress']['phone'];
            $customer->save();
        }

        $settings = SiteSetting::first();
        if ($validated['paymentMethod'] === 'cod' && $settings && ! $settings->cod_available) {
            return response()->json(['message' => 'Cash on Delivery is currently unavailable.'], 422);
        }

        $checkoutSource = ($validated['checkoutSource'] ?? 'cart') === 'buy_now' ? 'buy_now' : 'cart';
        $isCod = $validated['paymentMethod'] === 'cod';
        $whatsappOptIn = (bool) ($validated['whatsappOptIn'] ?? false);
        $rawWhatsappPhone = trim((string) ($validated['whatsappPhone'] ?? '')) ?: $validated['shippingAddress']['phone'];
        $normalizedWhatsappPhone = $whatsappOptIn ? WhatsAppCloudService::normalizePhone($rawWhatsappPhone) : '';
        if ($whatsappOptIn && $normalizedWhatsappPhone === '') {
            return response()->json(['message' => 'Please enter a valid 10-digit WhatsApp mobile number or opt out of WhatsApp updates.'], 422);
        }

        $shippingQuote = $this->shipping->calculateForDestination(
            $validated['shippingAddress']['pinCode'],
            $validated['shippingAddress']['state'],
            $validated['shippingAddress']['city'],
        );

        $order = DB::transaction(function () use (
            $customer,
            $validated,
            $settings,
            $checkoutSource,
            $isCod,
            $whatsappOptIn,
            $normalizedWhatsappPhone,
            $shippingQuote,
        ): Order {
            $subtotal = 0;
            $preparedItems = [];

            foreach ($validated['items'] as $line) {
                $product = Product::lockForUpdate()->findOrFail((int) $line['productId']);
                $variant = null;
                if (! empty($line['variantId'])) {
                    $variant = ProductVariant::where('id', (int) $line['variantId'])
                        ->where('product_id', $product->id)
                        ->lockForUpdate()
                        ->firstOrFail();
                }

                $qty = (int) $line['quantity'];
                $unitPrice = $variant ? $variant->price_paise : $product->price_paise;
                $unitMrp = $variant ? $variant->mrp_paise : $product->mrp_paise;

                $available = $variant ? $variant->stock : $product->stock;
                if ($available < $qty) {
                    abort(422, "Insufficient stock for {$product->name}.");
                }

                if ($isCod) {
                    if ($variant) {
                        $variant->decrement('stock', $qty);
                    }
                    $product->decrement('stock', min($product->stock, $qty));
                }

                $subtotal += $unitPrice * $qty;
                $preparedItems[] = [
                    'product_id' => $product->id,
                    'variant_id' => $variant?->id,
                    'product_name' => $product->name,
                    'variant_name' => $variant?->name,
                    'quantity' => $qty,
                    'price_paise' => $unitPrice,
                    'mrp_paise' => $unitMrp,
                    'image' => $product->images[0] ?? '',
                ];
            }

            $couponDiscount = 0;
            $appliedCoupon = null;
            if (! empty($validated['couponCode'])) {
                $check = CartCalculator::validateCoupon($validated['couponCode'], $subtotal);
                if ($check['valid']) {
                    $couponDiscount = $check['discount'];
                    $appliedCoupon = strtoupper(trim($validated['couponCode']));
                    if ($isCod) {
                        \App\Models\Coupon::where('code', $appliedCoupon)->increment('used_count');
                    }
                }
            }

            $shippingPaise = (int) $shippingQuote['shippingPaise'];
            $codCharge = $isCod ? ($settings?->cod_charge_paise ?? 0) : 0;
            $total = max(0, $subtotal - $couponDiscount + $shippingPaise + $codCharge);

            $order = Order::create([
                'order_number' => Order::generateUniqueOrderNumber(),
                'customer_id' => $customer->id,
                'subtotal_paise' => $subtotal,
                'shipping_paise' => $shippingPaise,
                'shipping_tariff_code' => $shippingQuote['tariffCode'],
                'shipping_tariff_label' => $shippingQuote['tariffLabel'],
                'estimated_delivery' => $shippingQuote['estimatedDelivery'],
                'cod_charge_paise' => $codCharge,
                'coupon_code' => $appliedCoupon,
                'coupon_discount_paise' => $couponDiscount,
                'total_paise' => $total,
                'payment_method' => $validated['paymentMethod'],
                'payment_status' => 'pending',
                'refund_status' => 'none',
                'fulfillment_status' => 'placed',
                'is_confirmed' => $isCod,
                'checkout_source' => $checkoutSource,
                'status_history' => [[
                    'fromStatus' => '',
                    'toStatus' => 'placed',
                    'timestamp' => now()->toIso8601String(),
                    'note' => $isCod ? 'COD order placed by customer' : 'Razorpay payment initiated by customer',
                    'actorType' => 'customer',
                ]],
                'shipping_address' => $validated['shippingAddress'],
                'whatsapp_opt_in' => $whatsappOptIn,
                'whatsapp_phone' => $normalizedWhatsappPhone ?: null,
                'whatsapp_admin_notified_at' => $isCod ? now() : null,
                'payment_window_expires_at' => $isCod ? null : now()->addMinutes(10),
                'stock_deducted_at' => $isCod ? now() : null,
                'cart_cleared_at' => ($isCod && $checkoutSource === 'cart') ? now() : null,
                'is_demo_order' => false,
            ]);

            foreach ($preparedItems as $itemData) {
                $order->items()->create($itemData);
            }

            // Only clear purchased Cart items immediately for confirmed COD cart orders.
            // For Razorpay and Buy Now, cart stays intact until Razorpay capture is verified.
            if ($isCod && $checkoutSource === 'cart') {
                $cart = Cart::where('customer_id', $customer->id)->with('items')->first();
                if ($cart) {
                    foreach ($preparedItems as $itemData) {
                        $variantKey = $itemData['variant_id'] ? (int) $itemData['variant_id'] : 0;
                        $cartItem = $cart->items()
                            ->where('product_id', $itemData['product_id'])
                            ->where('variant_key', $variantKey)
                            ->first();
                        if ($cartItem) {
                            if ($cartItem->quantity <= $itemData['quantity']) {
                                $cartItem->delete();
                            } else {
                                $cartItem->update(['quantity' => $cartItem->quantity - $itemData['quantity']]);
                            }
                        }
                    }
                    if ($cart->items()->count() === 0) {
                        $cart->update(['coupon_code' => null]);
                    }
                }
            }

            return $order;
        });

        if ($isCod) {
            $this->whatsapp->sendAdminNewOrderNotification($order->fresh('items'));
            SendWhatsAppNotificationJob::dispatchAfterResponse('order_confirmed', $order->id);
        }

        return response()->json(['data' => $order->fresh('items')->toApiArray()], 201);
    }

    public function requestCancellation(Request $request, int $id): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();
        $validated = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);
        $reason = trim($validated['reason']);
        if (mb_strlen($reason) < 3) {
            return response()->json([
                'message' => 'Please enter a valid cancellation reason (at least 3 characters).',
                'errors' => ['reason' => ['Please enter a valid cancellation reason (at least 3 characters).']],
            ], 422);
        }

        $order = Order::with(['items', 'cancellationRequest', 'customer'])
            ->where('id', $id)
            ->where('customer_id', $customer->id)
            ->first();
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if (! $order->is_confirmed || ! in_array($order->fulfillment_status, ['placed', 'confirmed', 'accepted', 'packed'], true)) {
            return response()->json(['message' => 'This order can no longer be requested for cancellation.'], 422);
        }

        if ($order->cancellationRequests()->where('status', OrderCancellationRequest::STATUS_REQUESTED)->exists()) {
            return response()->json(['message' => 'A cancellation request is already pending admin review for this order.'], 422);
        }

        $cancelReq = DB::transaction(function () use ($order, $customer, $reason): OrderCancellationRequest {
            /** @var Order $locked */
            $locked = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();

            $created = OrderCancellationRequest::create([
                'order_id' => $locked->id,
                'customer_id' => $customer->id,
                'reason' => $reason,
                'status' => OrderCancellationRequest::STATUS_REQUESTED,
                'requested_at' => now(),
            ]);

            $history = is_array($locked->status_history) ? $locked->status_history : [];
            $history[] = [
                'fromStatus' => $locked->fulfillment_status,
                'toStatus' => $locked->fulfillment_status,
                'timestamp' => now()->toIso8601String(),
                'note' => 'Cancellation Requested: '.$reason,
                'actorType' => 'customer',
                'actorLabel' => $customer->name ?? 'Customer',
            ];

            $locked->update([
                'status_history' => $history,
            ]);

            return $created;
        });

        try {
            $this->whatsapp->sendAdminCancellationRequestAlert($order->fresh(['customer', 'items']), $cancelReq);
        } catch (\Throwable $e) {
            Log::warning('Admin WhatsApp cancellation request notification failed', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
        }

        return response()->json([
            'data' => $order->fresh(['items', 'cancellationRequest'])->toApiArray(),
            'message' => 'Cancellation request submitted for admin review.',
        ]);
    }

    public function requestReturn(Request $request, int $id): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();
        $validated = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']]);

        $order = Order::where('id', $id)->where('customer_id', $customer->id)->first();
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if ($order->fulfillment_status !== 'delivered') {
            return response()->json(['message' => 'Returns are available only after delivery.'], 422);
        }

        $history = $order->status_history ?? [];
        $history[] = [
            'fromStatus' => $order->fulfillment_status,
            'toStatus' => 'return_requested',
            'timestamp' => now()->toIso8601String(),
            'note' => 'Return requested: '.$validated['reason'],
            'actorType' => 'customer',
        ];

        $order->update([
            'fulfillment_status' => 'return_requested',
            'status_history' => $history,
        ]);

        return response()->json(['data' => $order->fresh('items')->toApiArray()]);
    }

    public function createRazorpayOrder(Request $request): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();
        $validated = $request->validate(['orderId' => ['required', 'integer']]);

        $order = Order::where('id', (int) $validated['orderId'])
            ->where('customer_id', $customer->id)
            ->first();
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if ($order->payment_method !== 'razorpay') {
            return response()->json([
                'message' => 'Razorpay payment is not enabled for this Cash on Delivery order.',
            ], 422);
        }

        if ($order->payment_status === 'paid') {
            return response()->json(['message' => 'This order has already been paid.'], 422);
        }

        if (in_array($order->fulfillment_status, ['cancelled', 'declined'], true)) {
            return response()->json(['message' => 'Cancelled or declined orders cannot be paid online.'], 422);
        }

        if ((int) $order->total_paise < 100) {
            return response()->json(['message' => 'Order total must be at least ₹1.00 for Razorpay checkout.'], 422);
        }

        try {
            $this->gateway->ensureConfiguredForMode();
        } catch (\Throwable $exception) {
            Log::warning('Razorpay configuration check failed.', ['error' => $exception->getMessage()]);

            return response()->json([
                'message' => 'Online Razorpay payments are unavailable right now. Please try again or choose Cash on Delivery.',
            ], 503);
        }

        try {
            $updatedOrder = DB::transaction(function () use ($order, $customer): Order {
                /** @var Order $locked */
                $locked = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();

                if ($locked->payment_status === 'paid') {
                    return $locked;
                }

                if (! $locked->razorpay_order_id) {
                    $rzpOrder = $this->gateway->createOrder(
                        (int) $locked->total_paise,
                        $locked->order_number,
                        [
                            'local_order_id' => (string) $locked->id,
                            'order_number' => $locked->order_number,
                            'customer_id' => (string) $customer->id,
                            'mode' => $this->gateway->mode(),
                        ],
                    );

                    $razorpayOrderId = (string) ($rzpOrder['id'] ?? '');
                    if ($razorpayOrderId === '') {
                        throw new \RuntimeException('Razorpay did not return an order identifier.');
                    }

                    $metadata = is_array($locked->payment_metadata) ? $locked->payment_metadata : [];
                    $metadata['razorpay_order'] = [
                        'id' => $razorpayOrderId,
                        'amount' => (int) ($rzpOrder['amount'] ?? $locked->total_paise),
                        'currency' => (string) ($rzpOrder['currency'] ?? 'INR'),
                        'receipt' => (string) ($rzpOrder['receipt'] ?? $locked->order_number),
                        'status' => (string) ($rzpOrder['status'] ?? 'created'),
                    ];

                    $locked->update([
                        'razorpay_order_id' => $razorpayOrderId,
                        'payment_mode' => $this->gateway->mode(),
                        'payment_window_expires_at' => $locked->payment_window_expires_at ?? now()->addMinutes(10),
                        'payment_metadata' => $metadata,
                    ]);
                } elseif (! $locked->payment_mode || ! $locked->payment_window_expires_at) {
                    $locked->update([
                        'payment_mode' => $locked->payment_mode ?: $this->gateway->mode(),
                        'payment_window_expires_at' => $locked->payment_window_expires_at ?? now()->addMinutes(10),
                    ]);
                }

                return $locked->fresh();
            });
        } catch (\Throwable $exception) {
            Log::error('Failed to create Razorpay order.', [
                'order_id' => $order->id,
                'error' => $exception->getMessage(),
            ]);

            return response()->json([
                'message' => 'Unable to initialize Razorpay payment right now. Please try again.',
            ], 502);
        }

        $shipping = is_array($updatedOrder->shipping_address) ? $updatedOrder->shipping_address : [];
        $prefill = [
            'name' => trim((string) ($shipping['name'] ?? $shipping['fullName'] ?? $customer->name ?? '')),
            'email' => trim((string) ($shipping['email'] ?? $customer->email ?? '')),
            'contact' => trim((string) ($shipping['phone'] ?? $customer->phone ?? '')),
        ];

        return response()->json([
            'data' => [
                'razorpayOrderId' => (string) $updatedOrder->razorpay_order_id,
                'amountPaise' => (int) $updatedOrder->total_paise,
                'currency' => 'INR',
                'keyId' => $this->gateway->keyId(),
                'mode' => $this->gateway->mode(),
                'orderNumber' => $updatedOrder->order_number,
                'paymentWindowExpiresAt' => $updatedOrder->payment_window_expires_at?->toIso8601String(),
                'prefill' => $prefill,
            ],
        ]);
    }

    public function verifyRazorpayPayment(Request $request): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();
        $validated = $request->validate([
            'orderId' => ['required', 'integer'],
            'razorpay_order_id' => ['required', 'string', 'max:100'],
            'razorpay_payment_id' => ['required', 'string', 'max:100'],
            'razorpay_signature' => ['required', 'string', 'max:256'],
        ]);

        $order = Order::where('id', (int) $validated['orderId'])
            ->where('customer_id', $customer->id)
            ->first();
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if ($order->payment_method !== 'razorpay') {
            return response()->json(['message' => 'Order is not a Razorpay order.'], 422);
        }

        if ($this->gateway->keySecret() === '' || $this->gateway->keyId() === '') {
            return response()->json(['message' => 'Razorpay credentials are not configured.'], 503);
        }

        $razorpayOrderId = trim((string) $validated['razorpay_order_id']);
        $razorpayPaymentId = trim((string) $validated['razorpay_payment_id']);
        $razorpaySignature = trim((string) $validated['razorpay_signature']);

        if (! $order->razorpay_order_id || $order->razorpay_order_id !== $razorpayOrderId) {
            return response()->json(['message' => 'Razorpay order does not match this order.'], 422);
        }

        if (! $this->gateway->verifyPaymentSignature($razorpayOrderId, $razorpayPaymentId, $razorpaySignature)) {
            return response()->json(['message' => 'Payment signature verification failed.'], 422);
        }

        if ($order->payment_status === 'paid') {
            if ($order->razorpay_payment_id === $razorpayPaymentId) {
                return response()->json([
                    'data' => [
                        'verified' => true,
                        'order' => $order->fresh('items')->toApiArray(),
                    ],
                ]);
            }

            return response()->json(['message' => 'This order has already been paid with another transaction.'], 422);
        }

        try {
            $payment = $this->gateway->fetchPayment($razorpayPaymentId);
        } catch (\Throwable $exception) {
            Log::warning('Failed to fetch Razorpay payment for verification.', [
                'order_id' => $order->id,
                'razorpay_payment_id' => $razorpayPaymentId,
                'error' => $exception->getMessage(),
            ]);

            return response()->json([
                'message' => 'Unable to confirm payment capture with Razorpay right now. Please check your order status shortly.',
            ], 502);
        }

        $paymentStatus = strtolower((string) ($payment['status'] ?? ''));
        $paymentOrderId = (string) ($payment['order_id'] ?? '');
        $paymentAmount = (int) ($payment['amount'] ?? 0);
        $paymentCurrency = strtoupper((string) ($payment['currency'] ?? ''));

        if ($paymentOrderId !== $razorpayOrderId) {
            return response()->json(['message' => 'Razorpay payment does not belong to this Razorpay order.'], 422);
        }

        if ($paymentCurrency !== 'INR' || $paymentAmount !== (int) $order->total_paise) {
            return response()->json(['message' => 'Verified payment amount or currency does not match the order total.'], 422);
        }

        if ($paymentStatus !== 'captured') {
            return response()->json([
                'message' => 'Payment has not been captured by Razorpay yet.',
            ], 422);
        }

        $result = $this->lifecycle->confirmCapturedPayment(
            $order,
            $razorpayOrderId,
            $razorpayPaymentId,
            $payment,
            $this->gateway->mode(),
            'verify',
        );

        if ($result['conflict']) {
            return response()->json(['message' => 'This order has already been paid with another transaction.'], 422);
        }

        return response()->json([
            'data' => [
                'verified' => true,
                'order' => $result['order']->toApiArray(),
            ],
        ]);
    }

    /**
     * Reconcile a Razorpay checkout attempt cleanly when the customer presses Back,
     * closes checkout unexpectedly, reloads the page, or reaches the 10-minute timer end.
     * Never automatically marks a pending payment as failed solely due to timer expiry.
     */
    public function reconcileRazorpayStatus(Request $request, int $orderId): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();

        $order = Order::with('items')
            ->where('id', $orderId)
            ->where('customer_id', $customer->id)
            ->first();
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if ($order->payment_status === 'paid') {
            return response()->json([
                'data' => [
                    'status' => 'captured',
                    'order' => $order->toApiArray(),
                ],
            ]);
        }

        if ($order->payment_method !== 'razorpay' || ! $order->razorpay_order_id) {
            return response()->json([
                'data' => [
                    'status' => $order->payment_status === 'failed' ? 'failed' : 'pending',
                    'order' => $order->toApiArray(),
                ],
            ]);
        }

        try {
            $payments = $this->gateway->fetchOrderPayments($order->razorpay_order_id);
        } catch (\Throwable $e) {
            Log::info('Razorpay reconciliation query unavailable; retaining pending state.', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'data' => [
                    'status' => $order->payment_status === 'failed' ? 'failed' : 'pending',
                    'reconciled' => false,
                    'order' => $order->toApiArray(),
                ],
            ]);
        }

        foreach ($payments as $p) {
            if (
                strtolower((string) ($p['status'] ?? '')) === 'captured' &&
                (int) ($p['amount'] ?? 0) === (int) $order->total_paise &&
                strtoupper((string) ($p['currency'] ?? '')) === 'INR'
            ) {
                $pid = (string) ($p['id'] ?? '');
                if ($pid !== '') {
                    $result = $this->lifecycle->confirmCapturedPayment(
                        $order,
                        $order->razorpay_order_id,
                        $pid,
                        $p,
                        $this->gateway->mode(),
                        'reconcile',
                    );

                    return response()->json([
                        'data' => [
                            'status' => 'captured',
                            'reconciled' => true,
                            'order' => $result['order']->toApiArray(),
                        ],
                    ]);
                }
            }
        }

        // Check if any payment attempt failed cleanly on Razorpay without leaving a captured payment
        $failedPayment = collect($payments)->first(fn ($p) => strtolower((string) ($p['status'] ?? '')) === 'failed');
        $hasProcessingAttempt = collect($payments)->contains(
            fn ($p) => in_array(strtolower((string) ($p['status'] ?? '')), ['created', 'authorized'], true),
        );

        if ($failedPayment && ! $hasProcessingAttempt && $order->payment_status !== 'paid') {
            $reason = trim((string) (
                $failedPayment['error_description']
                ?? $failedPayment['error_reason']
                ?? 'Payment failed at Razorpay.'
            ));
            $order->update([
                'payment_status' => 'failed',
                'razorpay_payment_id' => (string) ($failedPayment['id'] ?? $order->razorpay_payment_id),
                'payment_failure_reason' => mb_substr($reason, 0, 500),
            ]);

            return response()->json([
                'data' => [
                    'status' => 'failed',
                    'reconciled' => true,
                    'order' => $order->fresh('items')->toApiArray(),
                ],
            ]);
        }

        return response()->json([
            'data' => [
                'status' => $order->payment_status === 'failed' ? 'failed' : 'pending',
                'reconciled' => true,
                'order' => $order->fresh('items')->toApiArray(),
            ],
        ]);
    }

    public function recordRazorpayFailure(Request $request): JsonResponse
    {
        /** @var Customer $customer */
        $customer = $request->user();
        $validated = $request->validate([
            'orderId' => ['required', 'integer'],
            'razorpay_order_id' => ['nullable', 'string', 'max:100'],
            'razorpay_payment_id' => ['nullable', 'string', 'max:100'],
            'reason' => ['nullable', 'string', 'max:500'],
            'code' => ['nullable', 'string', 'max:120'],
            'source' => ['nullable', 'string', 'max:60'],
        ]);

        $order = Order::where('id', (int) $validated['orderId'])
            ->where('customer_id', $customer->id)
            ->first();
        if (! $order) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        if ($order->payment_method !== 'razorpay') {
            return response()->json(['message' => 'Order is not a Razorpay order.'], 422);
        }

        $suppliedOrderId = trim((string) ($validated['razorpay_order_id'] ?? ''));
        if ($suppliedOrderId !== '' && $order->razorpay_order_id && $suppliedOrderId !== $order->razorpay_order_id) {
            return response()->json(['message' => 'Razorpay order does not match this order.'], 422);
        }

        $updated = DB::transaction(function () use ($order, $validated): Order {
            /** @var Order $locked */
            $locked = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($locked->payment_status === 'paid') {
                return $locked->load('items');
            }

            $reason = trim((string) ($validated['reason'] ?? 'Payment was declined or failed during Razorpay checkout.'));
            $paymentId = trim((string) ($validated['razorpay_payment_id'] ?? ''));
            $metadata = is_array($locked->payment_metadata) ? $locked->payment_metadata : [];
            $metadata['last_failure'] = [
                'source' => $validated['source'] ?? 'checkout',
                'code' => $validated['code'] ?? null,
                'payment_id' => $paymentId !== '' ? $paymentId : null,
                'reason' => mb_substr($reason, 0, 500),
                'recorded_at' => now()->toIso8601String(),
            ];

            $locked->update([
                'payment_status' => 'failed',
                'payment_mode' => $this->gateway->mode(),
                'razorpay_payment_id' => $paymentId !== '' ? $paymentId : $locked->razorpay_payment_id,
                'payment_failure_reason' => mb_substr($reason, 0, 500),
                'payment_metadata' => $metadata,
            ]);

            return $locked->fresh('items');
        });

        return response()->json([
            'data' => [
                'order' => $updated->toApiArray(),
            ],
        ]);
    }
}
