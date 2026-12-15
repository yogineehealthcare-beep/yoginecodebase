<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductVariant extends Model
{
    protected $fillable = [
        'product_id',
        'name',
        'sku',
        'mrp_paise',
        'price_paise',
        'stock',
        'weight_grams',
        'is_default',
    ];

    protected function casts(): array
    {
        return [
            'mrp_paise' => 'integer',
            'price_paise' => 'integer',
            'stock' => 'integer',
            'weight_grams' => 'integer',
            'is_default' => 'boolean',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function toApiArray(): array
    {
        $mrpPaise = (int) $this->mrp_paise;
        $pricePaise = (int) $this->price_paise;
        $cleanName = $this->name !== null ? trim((string) $this->name) : '';

        return [
            'id' => (string) $this->id,
            'name' => $cleanName !== '' ? $cleanName : null,
            'sku' => $this->sku,
            'mrpPaise' => $mrpPaise,
            'pricePaise' => $pricePaise,
            'discountPercent' => Product::computeDiscountPercent($mrpPaise, $pricePaise),
            'stock' => (int) $this->stock,
            'weightGrams' => $this->weight_grams !== null ? (int) $this->weight_grams : null,
            'isDefault' => (bool) $this->is_default,
        ];
    }
}
