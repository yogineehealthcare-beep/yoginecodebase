<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Str;

class Order extends Model
{
    protected $fillable = [
        'order_number',
        'customer_id',
        'subtotal_paise',
        'shipping_paise',
        'shipping_tariff_code',
        'shipping_tariff_label',
        'estimated_delivery',
        'cod_charge_paise',
        'coupon_code',
        'coupon_discount_paise',
        'total_paise',
        'payment_method',
        'payment_mode',
        'payment_status',
        'refund_status',
        'refund_note',
        'fulfillment_status',
        'is_confirmed',
        'checkout_source',
        'status_history',
        'shipping_address',
        'whatsapp_opt_in',
        'whatsapp_phone',
        'whatsapp_admin_notified_at',
        'accepted_at',
        'declined_at',
        'decline_reason',
        'last_status_actor_type',
        'last_status_actor_label',
        'razorpay_order_id',
        'razorpay_payment_id',
        'payment_captured_at',
        'payment_window_expires_at',
        'payment_failure_reason',
        'payment_metadata',
        'stock_deducted_at',
        'cart_cleared_at',
        'is_demo_order',
    ];

    protected function casts(): array
    {
        return [
            'subtotal_paise' => 'integer',
            'shipping_paise' => 'integer',
            'cod_charge_paise' => 'integer',
            'coupon_discount_paise' => 'integer',
            'total_paise' => 'integer',
            'is_confirmed' => 'boolean',
            'whatsapp_opt_in' => 'boolean',
            'status_history' => 'array',
            'shipping_address' => 'array',
            'whatsapp_admin_notified_at' => 'datetime',
            'accepted_at' => 'datetime',
            'declined_at' => 'datetime',
            'payment_captured_at' => 'datetime',
            'payment_window_expires_at' => 'datetime',
            'stock_deducted_at' => 'datetime',
            'cart_cleared_at' => 'datetime',
            'payment_metadata' => 'array',
            'is_demo_order' => 'boolean',
        ];
    }

    public static function generateUniqueOrderNumber(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $date = now()->format('Ymd');
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $suffix = '';
            for ($i = 0; $i < 6; $i++) {
                $suffix .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            $candidate = "YH-{$date}-{$suffix}";
            if (! self::where('order_number', $candidate)->exists()) {
                return $candidate;
            }
        }

        return 'YH-'.$date.'-'.strtoupper(Str::random(6));
    }

    public function scopeConfirmed($query)
    {
        return $query->where('is_confirmed', true);
    }

    public function scopeAttempts($query)
    {
        return $query->where('is_confirmed', false);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function webhookEvents(): HasMany
    {
        return $this->hasMany(RazorpayWebhookEvent::class);
    }

    public function whatsappLogs(): HasMany
    {
        return $this->hasMany(WhatsAppMessageLog::class)->orderByDesc('id');
    }

    public function cancellationRequests(): HasMany
    {
        return $this->hasMany(OrderCancellationRequest::class)->orderByDesc('id');
    }

    public function cancellationRequest(): HasOne
    {
        return $this->hasOne(OrderCancellationRequest::class)->latestOfMany('id');
    }

    public function toApiArray(): array
    {
        $this->loadMissing('items', 'cancellationRequest');

        return [
            'id' => (string) $this->id,
            'orderNumber' => $this->order_number,
            'customerId' => $this->customer_id ? (string) $this->customer_id : '',
            'items' => $this->items->map(fn (OrderItem $i) => $i->toApiArray())->values()->all(),
            'subtotalPaise' => (int) $this->subtotal_paise,
            'shippingPaise' => (int) $this->shipping_paise,
            'shippingTariffCode' => $this->shipping_tariff_code,
            'shippingTariffLabel' => $this->shipping_tariff_label,
            'estimatedDelivery' => $this->estimated_delivery,
            'codChargePaise' => (int) $this->cod_charge_paise,
            'couponCode' => $this->coupon_code,
            'couponDiscountPaise' => (int) $this->coupon_discount_paise,
            'totalPaise' => (int) $this->total_paise,
            'paymentMethod' => $this->payment_method,
            'paymentMode' => $this->payment_mode,
            'paymentStatus' => $this->payment_status,
            'refundStatus' => $this->refund_status,
            'refundNote' => $this->refund_note,
            'fulfillmentStatus' => $this->fulfillment_status,
            'isConfirmed' => (bool) $this->is_confirmed,
            'checkoutSource' => $this->checkout_source ?? 'cart',
            'statusHistory' => $this->status_history ?? [],
            'shippingAddress' => $this->shipping_address ?? [],
            'whatsappOptIn' => (bool) $this->whatsapp_opt_in,
            'whatsappPhone' => $this->whatsapp_phone,
            'whatsappAdminNotifiedAt' => $this->whatsapp_admin_notified_at?->toIso8601String(),
            'acceptedAt' => $this->accepted_at?->toIso8601String(),
            'declinedAt' => $this->declined_at?->toIso8601String(),
            'declineReason' => $this->decline_reason,
            'lastStatusActorType' => $this->last_status_actor_type,
            'lastStatusActorLabel' => $this->last_status_actor_label,
            'razorpayOrderId' => $this->razorpay_order_id,
            'razorpayPaymentId' => $this->razorpay_payment_id,
            'paymentCapturedAt' => $this->payment_captured_at?->toIso8601String(),
            'paymentWindowExpiresAt' => $this->payment_window_expires_at?->toIso8601String(),
            'paymentFailureReason' => $this->payment_failure_reason,
            'cancellationRequest' => $this->cancellationRequest?->toApiArray(),
            'isDemoOrder' => (bool) $this->is_demo_order,
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
