<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Review extends Model
{
    protected $fillable = [
        'customer_id',
        'product_id',
        'order_id',
        'display_name',
        'rating',
        'title',
        'body',
        'status',
        'is_featured',
        'is_pinned',
        'is_verified_purchase',
        'sort_order',
        'moderator_id',
        'moderated_at',
        'admin_notes',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'is_featured' => 'boolean',
            'is_pinned' => 'boolean',
            'is_verified_purchase' => 'boolean',
            'sort_order' => 'integer',
            'moderated_at' => 'datetime',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function moderator(): BelongsTo
    {
        return $this->belongsTo(AdminUser::class, 'moderator_id');
    }

    public function media(): HasMany
    {
        return $this->hasMany(ReviewMedia::class);
    }

    public function toApiArray(bool $includeAdminFields = false): array
    {
        $this->loadMissing(['media', 'customer']);
        $verifiedPurchase = (bool) ($this->is_verified_purchase && $this->order_id !== null);

        $data = [
            'id' => (string) $this->id,
            'productId' => $this->product_id ? (string) $this->product_id : null,
            'customerId' => $this->customer_id ? (string) $this->customer_id : null,
            'orderId' => $this->order_id ? (string) $this->order_id : null,
            'displayName' => $this->display_name,
            'rating' => (int) $this->rating,
            'title' => $this->title,
            'body' => $this->body,
            'status' => $this->status,
            'isFeatured' => (bool) $this->is_featured,
            'isPinned' => (bool) $this->is_pinned,
            'isVerifiedBuyer' => $verifiedPurchase,
            'isVerifiedPurchase' => $verifiedPurchase,
            'sortOrder' => (int) $this->sort_order,
            'media' => $this->media->map(fn (ReviewMedia $m) => $m->toApiArray())->values()->all(),
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];

        if ($includeAdminFields) {
            $data['moderatorId'] = $this->moderator_id ? (string) $this->moderator_id : null;
            $data['moderatedAt'] = $this->moderated_at?->toIso8601String();
            $data['adminNotes'] = $this->admin_notes ?? '';
            $data['customerEmail'] = $this->customer?->email;
        }

        return $data;
    }
}
