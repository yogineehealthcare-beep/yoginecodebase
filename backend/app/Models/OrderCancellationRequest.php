<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderCancellationRequest extends Model
{
    public const STATUS_REQUESTED = 'requested';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';

    protected $fillable = [
        'order_id',
        'customer_id',
        'reason',
        'status',
        'admin_response',
        'reviewed_by_admin_id',
        'requested_at',
        'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'requested_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function reviewedByAdmin(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'reviewed_by_admin_id');
    }

    public function statusLabel(): string
    {
        return match ($this->status) {
            self::STATUS_REQUESTED => 'Cancellation Requested',
            self::STATUS_APPROVED => 'Approved',
            self::STATUS_REJECTED => 'Rejected',
            default => ucfirst((string) $this->status),
        };
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'orderId' => (string) $this->order_id,
            'customerId' => (string) $this->customer_id,
            'reason' => $this->reason,
            'status' => $this->status,
            'statusLabel' => $this->statusLabel(),
            'adminResponse' => $this->admin_response,
            'reviewedByAdminId' => $this->reviewed_by_admin_id ? (string) $this->reviewed_by_admin_id : null,
            'requestedAt' => $this->requested_at?->toIso8601String() ?? $this->created_at?->toIso8601String(),
            'reviewedAt' => $this->reviewed_at?->toIso8601String(),
        ];
    }
}
