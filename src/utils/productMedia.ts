import type { Product, ProductMediaItem, ProductMediaType } from '../types';

/**
 * Normalize a list of product media entries into consecutive sortOrder values,
 * preserving at most one primary enabled image and deriving backwards-compatible
 * `images` (primary first) and `videoUrl` fields.
 */
export function syncProductMediaPayload(rawItems: ProductMediaItem[]): {
  mediaItems: ProductMediaItem[];
  images: string[];
  videoUrl: string | undefined;
} {
  const cleaned: ProductMediaItem[] = rawItems
    .filter((item) => Boolean(item && item.url && item.url.trim()))
    .map((item, idx) => {
      const type: ProductMediaType = item.type === 'video' ? 'video' : 'image';
      const url = item.url.trim();
      return {
        id: (item.id || '').trim() || `pm-${idx + 1}`,
        type,
        url,
        sortOrder: Number.isFinite(item.sortOrder) ? item.sortOrder : idx,
        isEnabled: item.isEnabled !== false,
        isPrimary: type === 'image' && Boolean(item.isPrimary),
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);

  let primaryAssigned = false;
  const normalized = cleaned.map((item, idx) => {
    let isPrimary = false;
    if (item.type === 'image' && item.isEnabled && item.isPrimary && !primaryAssigned) {
      isPrimary = true;
      primaryAssigned = true;
    }
    return {
      ...item,
      sortOrder: idx,
      isPrimary,
    };
  });

  if (!primaryAssigned) {
    const firstEnabledImageIdx = normalized.findIndex(
      (item) => item.type === 'image' && item.isEnabled,
    );
    if (firstEnabledImageIdx >= 0) {
      normalized[firstEnabledImageIdx] = {
        ...normalized[firstEnabledImageIdx],
        isPrimary: true,
      };
    }
  }

  const enabledImages = normalized
    .filter((item) => item.type === 'image' && item.isEnabled)
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) || a.sortOrder - b.sortOrder)
    .map((item) => item.url);

  const firstVideo = normalized.find((item) => item.type === 'video' && item.isEnabled)?.url;

  return {
    mediaItems: normalized,
    images: enabledImages,
    videoUrl: firstVideo,
  };
}

/**
 * Resolve full admin or storefront gallery items for a product, falling back
 * gracefully to legacy `images` and `videoUrl` when `mediaItems` is absent.
 */
export function resolveProductMediaItems(
  product?: Pick<Product, 'mediaItems' | 'images' | 'videoUrl'> | null,
  enabledOnly = true,
): ProductMediaItem[] {
  if (!product) return [];

  let items: ProductMediaItem[];
  if (product.mediaItems && product.mediaItems.length > 0) {
    items = syncProductMediaPayload(product.mediaItems).mediaItems;
  } else {
    const legacy: ProductMediaItem[] = (product.images ?? [])
      .filter((u) => Boolean(u && u.trim()))
      .map((url, idx) => ({
        id: `pm-img-${idx + 1}`,
        type: 'image',
        url: url.trim(),
        sortOrder: idx,
        isEnabled: true,
        isPrimary: idx === 0,
      }));
    if (product.videoUrl && product.videoUrl.trim()) {
      legacy.push({
        id: 'pm-vid-1',
        type: 'video',
        url: product.videoUrl.trim(),
        sortOrder: legacy.length,
        isEnabled: true,
        isPrimary: false,
      });
    }
    items = legacy;
  }

  return enabledOnly ? items.filter((item) => item.isEnabled) : items;
}
