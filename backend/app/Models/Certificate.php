<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

class Certificate extends Model
{
    protected $fillable = [
        'title',
        'issuing_organization',
        'issued_date',
        'description',
        'image_path',
        'pdf_path',
        'sort_order',
        'is_published',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'is_published' => 'boolean',
        ];
    }

    public function scopePublished($query)
    {
        return $query->where('is_published', true);
    }

    public static function normalizeImagePath(?string $value): ?string
    {
        return Banner::normalizeStoredPath($value, 'image');
    }

    public static function normalizePdfPath(?string $value): ?string
    {
        $normalized = Banner::normalizeStoredPath($value, 'pdf');
        if ($normalized === null) {
            return null;
        }

        if (! preg_match('/\.pdf(\?.*)?$/i', $normalized)) {
            throw ValidationException::withMessages([
                'pdf' => ['Certificate document must be a valid PDF file.'],
            ]);
        }

        return $normalized;
    }

    public function toApiArray(): array
    {
        return [
            'id' => (string) $this->id,
            'title' => $this->title,
            'issuingOrganization' => $this->issuing_organization,
            'issuedDate' => $this->issued_date ?? '',
            'description' => $this->description ?? '',
            'imagePath' => $this->image_path,
            'imageUrl' => Banner::resolveMediaUrl($this->image_path),
            'pdfPath' => $this->pdf_path,
            'pdfUrl' => Banner::resolveMediaUrl($this->pdf_path),
            'sortOrder' => (int) $this->sort_order,
            'isPublished' => (bool) $this->is_published,
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
