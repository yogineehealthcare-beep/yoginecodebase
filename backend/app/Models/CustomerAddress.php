<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomerAddress extends Model
{
    protected $fillable = [
        'label',
        'address_type',
        'name',
        'phone',
        'email',
        'house_number',
        'street',
        'area',
        'landmark',
        'city',
        'state',
        'pin_code',
        'notes',
        'is_default',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'label' => $this->label ?? ucfirst((string) ($this->address_type ?: 'home')),
            'addressType' => $this->address_type ?: 'home',
            'name' => $this->name,
            'phone' => $this->phone,
            'email' => $this->email,
            'houseNumber' => $this->house_number,
            'street' => $this->street,
            'area' => $this->area,
            'landmark' => $this->landmark ?? '',
            'city' => $this->city,
            'state' => $this->state,
            'pinCode' => $this->pin_code ?? '',
            'notes' => $this->notes ?? '',
            'isDefault' => (bool) $this->is_default,
        ];
    }
}
