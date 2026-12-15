<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShippingPinRule extends Model
{
    protected $fillable = [
        'pin_pattern',
        'district',
        'state',
        'tariff_code',
        'estimate_group',
        'estimated_days_label',
        'notes',
        'is_active',
        'priority',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'priority' => 'integer',
        ];
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'pinPattern' => $this->pin_pattern,
            'district' => $this->district ?? '',
            'state' => $this->state ?? '',
            'tariffCode' => $this->tariff_code,
            'estimateGroup' => $this->estimate_group,
            'estimatedDaysLabel' => $this->estimated_days_label,
            'notes' => $this->notes ?? '',
            'isActive' => (bool) $this->is_active,
            'priority' => (int) $this->priority,
        ];
    }
}
