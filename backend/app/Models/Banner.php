<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class Banner extends Model
{
    protected $fillable = [
        'placement',
        'media_type',
        'title',
        'subheading',
        'subtitle',
        'description',
        'desktop_image',
        'mobile_image',
        'desktop_backup_image',
        'mobile_backup_image',
        'adaptation_report',
        'video_url',
        'poster_image',
        'focal_point',
        'index_caption',
        'button_text',
        'button_link',
        'secondary_button_text',
        'secondary_button_link',
        'sort_order',
        'is_active',
        'duration_seconds',
        'start_date',
        'end_date',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'duration_seconds' => 'integer',
            'is_active' => 'boolean',
            'adaptation_report' => 'array',
            'start_date' => 'datetime',
            'end_date' => 'datetime',
        ];
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true)
            ->where(function ($q) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', now());
            })
            ->where(function ($q) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', now());
            });
    }

    /**
     * Normalize an incoming image/media reference into a clean relative storage path
     * or approved static /assets path. Rejects temporary browser/base64 URLs and unsafe paths.
     */
    public static function normalizeStoredPath(?string $value, string $fieldName = 'image'): ?string
    {
        $trimmed = trim((string) ($value ?? ''));
        if ($trimmed === '') {
            return null;
        }

        $lower = strtolower($trimmed);
        if (str_starts_with($lower, 'blob:') || str_starts_with($lower, 'data:') || str_starts_with($lower, 'file:')) {
            throw ValidationException::withMessages([
                $fieldName => ['Temporary browser or inline data URLs cannot be stored. Please upload the file to Laravel storage.'],
            ]);
        }

        if (str_contains($trimmed, '..') || str_contains($trimmed, '\\') || preg_match('/\.(php\d*|phtml|phar|html?|exe|sh|bat|svg)(\?.*)?$/i', $trimmed)) {
            throw ValidationException::withMessages([
                $fieldName => ['Unsafe or unsupported media path rejected.'],
            ]);
        }

        // Convert full storage URLs (e.g. https://domain/storage/banners/x.jpg or /storage/banners/x.jpg)
        // into relative public disk paths (banners/x.jpg).
        if (preg_match('#^https?://#i', $trimmed)) {
            $parsedPath = (string) (parse_url($trimmed, PHP_URL_PATH) ?? '');
            if (str_starts_with($parsedPath, '/storage/')) {
                return ltrim(Str::after($parsedPath, '/storage/'), '/');
            }
            if (str_starts_with($parsedPath, '/assets/')) {
                return $parsedPath;
            }
            $host = strtolower((string) (parse_url($trimmed, PHP_URL_HOST) ?? ''));
            if (in_array($host, ['localhost', '127.0.0.1'], true)) {
                throw ValidationException::withMessages([
                    $fieldName => ['Local dev host URLs without /storage/ cannot be stored in the database.'],
                ]);
            }

            return $trimmed;
        }

        if (str_starts_with($trimmed, '/storage/')) {
            return ltrim(Str::after($trimmed, '/storage/'), '/');
        }

        if (str_starts_with($trimmed, 'storage/')) {
            return ltrim(Str::after($trimmed, 'storage/'), '/');
        }

        if (str_starts_with($trimmed, '/assets/') || str_starts_with($trimmed, 'assets/')) {
            return '/'.ltrim($trimmed, '/');
        }

        return ltrim($trimmed, '/');
    }

    /**
     * Resolve a stored banner media path into a public web URL served by Laravel /storage or static /assets.
     */
    public static function resolveMediaUrl(?string $path): ?string
    {
        $trimmed = trim((string) ($path ?? ''));
        if ($trimmed === '') {
            return null;
        }

        if (str_starts_with($trimmed, 'blob:') || str_starts_with($trimmed, 'data:')) {
            return null;
        }

        if (str_starts_with($trimmed, '/assets/') || str_starts_with($trimmed, 'assets/')) {
            return '/'.ltrim($trimmed, '/');
        }

        if (str_starts_with($trimmed, '/storage/')) {
            return $trimmed;
        }

        if (preg_match('#^https?://#i', $trimmed)) {
            return $trimmed;
        }

        $relative = ltrim($trimmed, '/');
        $storageUrl = Storage::disk('public')->url($relative);
        $urlPath = parse_url($storageUrl, PHP_URL_PATH);

        return $urlPath ? $urlPath : ('/storage/'.$relative);
    }

    /**
     * Whether a stored value points to an uploaded Laravel public-disk file safe for lifecycle cleanup.
     */
    public static function isManagedPublicStoragePath(?string $path): bool
    {
        $trimmed = ltrim(trim((string) ($path ?? '')), '/');

        return str_starts_with($trimmed, 'banners/')
            || str_starts_with($trimmed, 'products/')
            || str_starts_with($trimmed, 'certificates/')
            || str_starts_with($trimmed, 'botanicals/')
            || str_starts_with($trimmed, 'doctor/')
            || str_starts_with($trimmed, 'uploads/');
    }

    public function toApiArray(): array
    {
        $desktopUrl = self::resolveMediaUrl($this->desktop_image) ?? '';
        $mobileUrl = self::resolveMediaUrl($this->mobile_image) ?: $desktopUrl;
        $desktopBackupUrl = self::resolveMediaUrl($this->desktop_backup_image);
        $mobileBackupUrl = self::resolveMediaUrl($this->mobile_backup_image);
        $videoUrl = self::resolveMediaUrl($this->video_url);
        $posterUrl = self::resolveMediaUrl($this->poster_image);

        return [
            'id' => (string) $this->id,
            'placement' => $this->placement ?? 'banner_1',
            'mediaType' => $this->media_type ?? 'image',
            'title' => $this->title,
            'subheading' => $this->subheading ?? '',
            'subtitle' => $this->subtitle ?? '',
            'description' => $this->description ?? '',
            'desktopImagePath' => $this->desktop_image ?? '',
            'mobileImagePath' => $this->mobile_image ?? $this->desktop_image ?? '',
            'desktopImage' => $desktopUrl,
            'mobileImage' => $mobileUrl,
            'desktopImageUrl' => $desktopUrl,
            'mobileImageUrl' => $mobileUrl,
            'desktopBackupImagePath' => $this->desktop_backup_image,
            'desktopBackupImage' => $desktopBackupUrl,
            'mobileBackupImagePath' => $this->mobile_backup_image,
            'mobileBackupImage' => $mobileBackupUrl,
            'adaptationReport' => $this->adaptation_report,
            'videoUrl' => $videoUrl,
            'posterImage' => $posterUrl,
            'focalPoint' => $this->focal_point ?? 'center center',
            'indexCaption' => $this->index_caption,
            'buttonText' => $this->button_text ?? '',
            'buttonLink' => $this->button_link ?? '/shop',
            'secondaryButtonText' => $this->secondary_button_text,
            'secondaryButtonLink' => $this->secondary_button_link,
            'sortOrder' => (int) $this->sort_order,
            'durationSeconds' => max(2, (int) ($this->duration_seconds ?? 7)),
            'isActive' => (bool) $this->is_active,
            'startDate' => $this->start_date?->toIso8601String(),
            'endDate' => $this->end_date?->toIso8601String(),
            'createdAt' => $this->created_at?->toIso8601String() ?? now()->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String() ?? now()->toIso8601String(),
        ];
    }
}
