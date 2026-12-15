<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShippingTariff extends Model
{
    protected $fillable = [
        'code',
        'label',
        'description',
        'first_500g_paise',
        'additional_500g_paise',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'first_500g_paise' => 'integer',
            'additional_500g_paise' => 'integer',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'code' => $this->code,
            'label' => $this->label,
            'description' => $this->description ?? '',
            'first500gPaise' => (int) $this->first_500g_paise,
            'additional500gPaise' => (int) $this->additional_500g_paise,
            'isActive' => (bool) $this->is_active,
            'sortOrder' => (int) $this->sort_order,
        ];
    }
}
