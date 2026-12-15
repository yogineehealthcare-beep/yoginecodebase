<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    protected $fillable = [
        'category_id',
        'name',
        'slug',
        'sku',
        'description',
        'short_description',
        'ingredients',
        'usage',
        'safety_info',
        'additional_details',
        'mrp_paise',
        'price_paise',
        'stock',
        'weight_grams',
        'low_stock_threshold',
        'images',
        'desktop_card_image',
        'mobile_card_image',
        'video_url',
        'media_items',
        'badge',
        'is_featured',
        'is_best_seller',
        'status',
        'certificate_enabled',
        'certificate_title',
        'certificate_authority',
        'certificate_number',
        'certificate_issue_date',
        'certificate_file_path',
    ];

    protected function casts(): array
    {
        return [
            'mrp_paise' => 'integer',
            'price_paise' => 'integer',
            'stock' => 'integer',
            'weight_grams' => 'integer',
            'low_stock_threshold' => 'integer',
            'images' => 'array',
            'media_items' => 'array',
            'is_featured' => 'boolean',
            'is_best_seller' => 'boolean',
            'certificate_enabled' => 'boolean',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class)->orderBy('id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class);
    }

    public function approvedReviews(): HasMany
    {
        return $this->hasMany(Review::class)->where('status', 'approved');
    }

    public static function computeDiscountPercent(int $mrpPaise, int $pricePaise): int
    {
        if ($mrpPaise <= 0 || $pricePaise < 0 || $pricePaise >= $mrpPaise) {
            return 0;
        }

        return (int) round((($mrpPaise - $pricePaise) / $mrpPaise) * 100);
    }

    /**
     * Normalize structured media gallery items and derive backwards-compatible
     * `images` and `video_url` columns. Primary enabled image leads `images`.
     *
     * @param  array<int, array<string, mixed>>  $rawItems
     * @return array{media_items: array<int, array<string, mixed>>, images: array<int, string>, video_url: ?string}
     */
    public static function syncMediaPayload(array $rawItems): array
    {
        $filtered = [];
        foreach ($rawItems as $idx => $item) {
            if (! is_array($item)) {
                continue;
            }
            $url = trim((string) ($item['url'] ?? ''));
            if ($url === '') {
                continue;
            }
            $type = (($item['type'] ?? 'image') === 'video') ? 'video' : 'image';
            $filtered[] = [
                'id' => trim((string) ($item['id'] ?? '')) ?: ('pm-' . ($idx + 1) . '-' . substr(md5($url), 0, 6)),
                'type' => $type,
                'url' => $url,
                'sortOrder' => isset($item['sortOrder']) ? (int) $item['sortOrder'] : $idx,
                'isEnabled' => array_key_exists('isEnabled', $item) ? (bool) $item['isEnabled'] : true,
                'isPrimary' => $type === 'image' && ! empty($item['isPrimary']),
            ];
        }

        usort($filtered, fn (array $a, array $b) => $a['sortOrder'] <=> $b['sortOrder']);

        // Normalize consecutive sortOrder and enforce at most one primary image
        $primarySeen = false;
        foreach ($filtered as $idx => &$entry) {
            $entry['sortOrder'] = $idx;
            if ($entry['type'] === 'image' && $entry['isPrimary'] && $entry['isEnabled']) {
                if (! $primarySeen) {
                    $primarySeen = true;
                } else {
                    $entry['isPrimary'] = false;
                }
            } else {
                $entry['isPrimary'] = false;
            }
        }
        unset($entry);

        if (! $primarySeen) {
            foreach ($filtered as &$entry) {
                if ($entry['type'] === 'image' && $entry['isEnabled']) {
                    $entry['isPrimary'] = true;
                    break;
                }
            }
            unset($entry);
        }

        $enabledImages = array_values(array_filter(
            $filtered,
            fn (array $m) => $m['type'] === 'image' && $m['isEnabled']
        ));
        usort($enabledImages, fn (array $a, array $b) => ($b['isPrimary'] <=> $a['isPrimary']) ?: ($a['sortOrder'] <=> $b['sortOrder']));
        $images = array_values(array_map(fn (array $m) => $m['url'], $enabledImages));

        $firstVideo = null;
        foreach ($filtered as $m) {
            if ($m['type'] === 'video' && $m['isEnabled']) {
                $firstVideo = $m['url'];
                break;
            }
        }

        return [
            'media_items' => array_values($filtered),
            'images' => $images,
            'video_url' => $firstVideo,
        ];
    }

    /**
     * Resolve ordered gallery items (with graceful fallback to legacy images + video_url).
     *
     * @return array<int, array<string, mixed>>
     */
    public function resolveMediaItems(): array
    {
        $raw = $this->media_items;
        if (is_array($raw) && count($raw) > 0) {
            return self::syncMediaPayload($raw)['media_items'];
        }

        $items = [];
        $legacyImages = is_array($this->images) ? $this->images : [];
        foreach ($legacyImages as $idx => $url) {
            $cleanUrl = trim((string) $url);
            if ($cleanUrl === '') {
                continue;
            }
            $items[] = [
                'id' => 'pm-img-' . ($idx + 1),
                'type' => 'image',
                'url' => $cleanUrl,
                'sortOrder' => count($items),
                'isEnabled' => true,
                'isPrimary' => $idx === 0,
            ];
        }

        $legacyVideo = trim((string) ($this->video_url ?? ''));
        if ($legacyVideo !== '') {
            $items[] = [
                'id' => 'pm-vid-1',
                'type' => 'video',
                'url' => $legacyVideo,
                'sortOrder' => count($items),
                'isEnabled' => true,
                'isPrimary' => false,
            ];
        }

        return $items;
    }

    /**
     * Resolve optional product-specific certification details.
     *
     * @return array<string, mixed>|null
     */
    public function resolveCertificate(): ?array
    {
        $hasData = (bool) $this->certificate_enabled
            || trim((string) ($this->certificate_title ?? '')) !== ''
            || trim((string) ($this->certificate_number ?? '')) !== ''
            || trim((string) ($this->certificate_authority ?? '')) !== ''
            || trim((string) ($this->certificate_issue_date ?? '')) !== ''
            || trim((string) ($this->certificate_file_path ?? '')) !== '';

        if (! $hasData) {
            return null;
        }

        return [
            'enabled' => (bool) $this->certificate_enabled,
            'title' => (string) ($this->certificate_title ?? ''),
            'authority' => (string) ($this->certificate_authority ?? ''),
            'number' => (string) ($this->certificate_number ?? ''),
            'issueDate' => (string) ($this->certificate_issue_date ?? ''),
            'filePath' => $this->certificate_file_path,
            'fileUrl' => Banner::resolveMediaUrl($this->certificate_file_path),
        ];
    }

    public function toApiArray(): array
    {
        $this->loadMissing('variants');

        $approvedCount = $this->approvedReviews()->count();
        $avgRating = $approvedCount > 0 ? round((float) $this->approvedReviews()->avg('rating'), 1) : 0.0;
        $mrpPaise = (int) $this->mrp_paise;
        $pricePaise = (int) $this->price_paise;
        $mediaItems = $this->resolveMediaItems();

        return [
            'id' => (string) $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'sku' => $this->sku,
            'categoryId' => (string) $this->category_id,
            'description' => $this->description,
            'shortDescription' => $this->short_description ?? '',
            'ingredients' => $this->ingredients ?? '',
            'usage' => $this->usage ?? '',
            'safetyInfo' => $this->safety_info ?? '',
            'additionalDetails' => $this->additional_details,
            'mrpPaise' => $mrpPaise,
            'pricePaise' => $pricePaise,
            'discountPercent' => self::computeDiscountPercent($mrpPaise, $pricePaise),
            'stock' => (int) $this->stock,
            'weightGrams' => $this->weight_grams !== null ? (int) $this->weight_grams : null,
            'lowStockThreshold' => (int) $this->low_stock_threshold,
            'variants' => $this->variants->map(fn (ProductVariant $v) => $v->toApiArray())->values()->all(),
            'images' => $this->images ?? [],
            'desktopCardImage' => Banner::resolveMediaUrl($this->desktop_card_image),
            'mobileCardImage' => Banner::resolveMediaUrl($this->mobile_card_image),
            'desktopCardImagePath' => $this->desktop_card_image,
            'mobileCardImagePath' => $this->mobile_card_image,
            'videoUrl' => $this->video_url,
            'mediaItems' => $mediaItems,
            'badge' => $this->badge ?? '',
            'isFeatured' => (bool) $this->is_featured,
            'isBestSeller' => (bool) $this->is_best_seller,
            'status' => $this->status,
            'certificate' => $this->resolveCertificate(),
            'averageRating' => $avgRating,
            'reviewCount' => $approvedCount,
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
