<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WhatsAppMessageLog extends Model
{
    protected $table = 'whatsapp_message_logs';

    protected $fillable = [
        'order_id',
        'direction',
        'recipient_role',
        'recipient_phone',
        'message_type',
        'template_or_action',
        'provider_message_id',
        'status',
        'error_message',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'orderId' => $this->order_id ? (string) $this->order_id : null,
            'direction' => $this->direction,
            'recipientRole' => $this->recipient_role,
            'recipientPhone' => $this->recipient_phone,
            'messageType' => $this->message_type,
            'templateOrAction' => $this->template_or_action,
            'providerMessageId' => $this->provider_message_id,
            'status' => $this->status,
            'errorMessage' => $this->error_message,
            'createdAt' => $this->created_at?->toIso8601String(),
        ];
    }
}
