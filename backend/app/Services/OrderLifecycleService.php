<?php

namespace App\Services;

use App\Jobs\SendWhatsAppNotificationJob;
use App\Models\Cart;
use App\Models\Coupon;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderLifecycleService
{
    public const STATUS_LABELS = [
        'placed' => 'Order Placed',
        'accepted' => 'Order Accepted',
        'packed' => 'Packed',
        'dispatched' => 'Dispatched',
        'reached_nearest_hub' => 'Reached Nearest Hub',
        'out_for_delivery' => 'Out for Delivery',
        'delivered' => 'Delivered',
        'declined' => 'Declined',
        'cancelled' => 'Cancelled',
        'return_requested' => 'Return Requested',
        'returned' => 'Returned',
    ];

    public const ALLOWED_TRANSITIONS = [
        'placed' => ['accepted', 'declined', 'cancelled'],
        'accepted' => ['packed', 'declined', 'cancelled'],
        'packed' => ['dispatched', 'cancelled'],
        'dispatched' => ['reached_nearest_hub', 'out_for_delivery', 'delivered'],
        'reached_nearest_hub' => ['out_for_delivery', 'delivered'],
        'out_for_delivery' => ['delivered'],
        'delivered' => ['return_requested'],
        'return_requested' => ['returned'],
        'declined' => [],
        'cancelled' => [],
        'returned' => [],
    ];

    public function __construct(
        protected WhatsAppCloudService $whatsapp,
    ) {}

    public static function normalizeStatus(string $status): string
    {
        return match (strtolower(trim($status))) {
            'confirmed', 'accept' => 'accepted',
            'decline' => 'declined',
            'shipped' => 'dispatched',
            'nearest_hub', 'hub' => 'reached_nearest_hub',
            default => strtolower(trim($status)),
        };
    }

    /**
     * Atomically verify and confirm a captured Razorpay payment inside a row-locked transaction:
     * - Marks order paid & confirmed (`is_confirmed = true`)
     * - Deducts stock exactly once
     * - Increments coupon usage if applicable
     * - Clears ONLY the purchased items from Cart when checkout_source === 'cart' (never Buy Now)
     * - Fires Admin WhatsApp new-order alert idempotently after commit
     *
     * @return array{conflict: bool, order: Order, newlyConfirmed: bool}
     */
    public function confirmCapturedPayment(
        Order $order,
        string $razorpayOrderId,
        string $razorpayPaymentId,
        array $paymentData,
        string $mode,
        string $source = 'verify',
    ): array {
        $result = DB::transaction(function () use ($order, $razorpayOrderId, $razorpayPaymentId, $paymentData, $mode, $source): array {
            /** @var Order $locked */
            $locked = Order::with('items')->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($locked->payment_status === 'paid') {
                if ($locked->razorpay_payment_id && $locked->razorpay_payment_id !== $razorpayPaymentId) {
                    return ['conflict' => true, 'order' => $locked, 'newlyConfirmed' => false, 'shouldNotifyAdmin' => false];
                }

                $shouldNotify = $locked->whatsapp_admin_notified_at === null;
                if ($shouldNotify) {
                    $locked->update(['whatsapp_admin_notified_at' => now()]);
                }

                return ['conflict' => false, 'order' => $locked, 'newlyConfirmed' => false, 'shouldNotifyAdmin' => $shouldNotify];
            }

            if ($locked->stock_deducted_at === null) {
                $this->deductStockForOrderItems($locked);
            }

            if ($locked->coupon_code) {
                Coupon::where('code', $locked->coupon_code)->increment('used_count');
            }

            if ($locked->checkout_source === 'cart' && $locked->cart_cleared_at === null && $locked->customer_id) {
                $this->clearCompletedCheckoutItemsFromCart($locked);
            }

            $metadata = is_array($locked->payment_metadata) ? $locked->payment_metadata : [];
            $metadata[$source === 'webhook' ? 'webhook_captured' : 'verified_payment'] = [
                'payment_id' => $razorpayPaymentId,
                'order_id' => $razorpayOrderId,
                'status' => $paymentData['status'] ?? 'captured',
                'method' => $paymentData['method'] ?? null,
                'amount' => (int) ($paymentData['amount'] ?? $locked->total_paise),
                'currency' => strtoupper((string) ($paymentData['currency'] ?? 'INR')),
                'confirmed_via' => $source,
                'captured_at' => now()->toIso8601String(),
            ];

            $shouldNotify = $locked->whatsapp_admin_notified_at === null;
            $locked->update([
                'payment_status' => 'paid',
                'payment_mode' => $mode,
                'is_confirmed' => true,
                'razorpay_order_id' => $locked->razorpay_order_id ?: $razorpayOrderId,
                'razorpay_payment_id' => $razorpayPaymentId,
                'payment_captured_at' => $locked->payment_captured_at ?? now(),
                'payment_failure_reason' => null,
                'payment_metadata' => $metadata,
                'stock_deducted_at' => $locked->stock_deducted_at ?? now(),
                'cart_cleared_at' => $locked->checkout_source === 'cart' ? ($locked->cart_cleared_at ?? now()) : null,
                'whatsapp_admin_notified_at' => $shouldNotify ? now() : $locked->whatsapp_admin_notified_at,
            ]);

            return [
                'conflict' => false,
                'order' => $locked->fresh('items'),
                'newlyConfirmed' => true,
                'shouldNotifyAdmin' => $shouldNotify,
            ];
        });

        if ($result['shouldNotifyAdmin'] && ! $result['conflict']) {
            $this->whatsapp->sendAdminNewOrderNotification($result['order']);
            SendWhatsAppNotificationJob::dispatchAfterResponse('order_confirmed', $result['order']->id);
        }

        return [
            'conflict' => $result['conflict'],
            'order' => $result['order'],
            'newlyConfirmed' => $result['newlyConfirmed'],
        ];
    }

    public function deductStockForOrderItems(Order $order): void
    {
        $order->loadMissing('items');
        foreach ($order->items as $item) {
            $product = Product::lockForUpdate()->find($item->product_id);
            if (! $product) {
                continue;
            }
            if ($item->variant_id) {
                $variant = ProductVariant::lockForUpdate()->find($item->variant_id);
                if ($variant) {
                    $variant->decrement('stock', min($variant->stock, (int) $item->quantity));
                }
            }
            $product->decrement('stock', min($product->stock, (int) $item->quantity));
        }
    }

    private function clearCompletedCheckoutItemsFromCart(Order $order): void
    {
        $cart = Cart::where('customer_id', $order->customer_id)->with('items')->first();
        if (! $cart) {
            return;
        }

        foreach ($order->items as $orderItem) {
            $variantKey = $orderItem->variant_id ? (int) $orderItem->variant_id : 0;
            $cartItem = $cart->items()
                ->where('product_id', $orderItem->product_id)
                ->where('variant_key', $variantKey)
                ->first();

            if (! $cartItem) {
                continue;
            }

            if ($cartItem->quantity <= $orderItem->quantity) {
                $cartItem->delete();
            } else {
                $cartItem->update(['quantity' => $cartItem->quantity - $orderItem->quantity]);
            }
        }

        if ($cart->items()->count() === 0) {
            $cart->update(['coupon_code' => null]);
        }
    }

    /**
     * Synchronized fulfillment status transition shared by Admin Dashboard and WhatsApp Webhooks.
     */
    public function transitionStatus(
        Order $order,
        string $rawToStatus,
        string $actorType = 'admin_dashboard',
        ?string $actorLabel = null,
        ?string $adminId = null,
        ?string $note = null,
    ): Order {
        $toStatus = self::normalizeStatus($rawToStatus);
        if (! array_key_exists($toStatus, self::STATUS_LABELS)) {
            throw ValidationException::withMessages([
                'status' => ["Unknown order status '{$rawToStatus}'."],
            ]);
        }

        $updatedOrder = DB::transaction(function () use ($order, $toStatus, $actorType, $actorLabel, $adminId, $note): Order {
            /** @var Order $locked */
            $locked = Order::with('items')->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if (! $locked->is_confirmed || ($locked->payment_method === 'razorpay' && $locked->payment_status !== 'paid' && $toStatus !== 'cancelled')) {
                throw ValidationException::withMessages([
                    'status' => ['Unpaid Razorpay payment attempts cannot be accepted or fulfilled.'],
                ]);
            }

            $current = self::normalizeStatus((string) $locked->fulfillment_status);
            if ($current === $toStatus) {
                throw ValidationException::withMessages([
                    'status' => ["Order {$locked->order_number} is already in status '{$toStatus}'."],
                ]);
            }

            $allowed = self::ALLOWED_TRANSITIONS[$current] ?? [];
            if (! in_array($toStatus, $allowed, true)) {
                throw ValidationException::withMessages([
                    'status' => ["Transition from '{$current}' to '{$toStatus}' is not permitted."],
                ]);
            }

            $history = is_array($locked->status_history) ? $locked->status_history : [];
            $history[] = [
                'fromStatus' => $current,
                'toStatus' => $toStatus,
                'timestamp' => now()->toIso8601String(),
                'note' => $note ?: self::STATUS_LABELS[$toStatus].' via '.($actorType === 'whatsapp_admin' ? 'WhatsApp' : 'Admin Dashboard'),
                'actorType' => $actorType,
                'actorLabel' => $actorLabel,
                'adminId' => $adminId,
            ];

            $updates = [
                'fulfillment_status' => $toStatus,
                'status_history' => $history,
                'last_status_actor_type' => $actorType,
                'last_status_actor_label' => $actorLabel,
            ];

            if ($toStatus === 'accepted') {
                $updates['accepted_at'] = $locked->accepted_at ?? now();
            } elseif ($toStatus === 'declined') {
                $updates['declined_at'] = $locked->declined_at ?? now();
                $updates['decline_reason'] = $note ? mb_substr(trim($note), 0, 500) : ($locked->decline_reason ?? 'Declined by store admin');
                if ($locked->payment_status === 'paid' && $locked->refund_status === 'none') {
                    $updates['refund_status'] = 'requested';
                    $updates['refund_note'] = trim('Prepaid order declined — queued for refund verification.'.($note ? " Reason: {$note}" : ''));
                }
            } elseif ($toStatus === 'cancelled') {
                if ($locked->payment_status === 'paid' && $locked->refund_status === 'none') {
                    $updates['refund_status'] = 'requested';
                    $updates['refund_note'] = trim('Prepaid order cancelled — queued for refund verification.'.($note ? " Reason: {$note}" : ''));
                }
            }

            $locked->update($updates);

            return $locked->fresh(['items', 'cancellationRequest']);
        });

        // Customer & Admin WhatsApp synchronization (never throws to block HTTP response)
        if (in_array($toStatus, ['accepted', 'declined', 'cancelled', 'packed', 'dispatched', 'reached_nearest_hub', 'out_for_delivery', 'delivered'], true)) {
            $this->whatsapp->sendCustomerStatusUpdate($updatedOrder, $toStatus);
        }

        // Push next staged Admin quick-reply menu so Admin can progress via WhatsApp seamlessly
        if (in_array($toStatus, ['accepted', 'packed', 'dispatched'], true)) {
            $this->whatsapp->sendAdminStatusMenu1($updatedOrder);
        } elseif ($toStatus === 'reached_nearest_hub') {
            $this->whatsapp->sendAdminStatusMenu2($updatedOrder);
        }

        return $updatedOrder;
    }
}
