<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class BotanicalIngredient extends Model
{
    protected $fillable = [
        'name',
        'scientific_name',
        'part_used',
        'quantity',
        'tagline',
        'description',
        'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'name' => $this->name,
            'scientificName' => $this->scientific_name,
            'partUsed' => (string) ($this->part_used ?? ''),
            'quantity' => (string) ($this->quantity ?? ''),
            'tagline' => (string) ($this->tagline ?? ''),
            'description' => (string) ($this->description ?? ''),
            'sortOrder' => (int) $this->sort_order,
            'isActive' => (bool) $this->is_active,
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
