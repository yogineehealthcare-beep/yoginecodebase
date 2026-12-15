import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Monitor, RefreshCw, Smartphone, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../ui';
import { getMediaService } from '../../services';
import {
  detectProductCardContainers,
  formatAspectRatio,
  type DetectedProductCardBox,
  type DetectedProductCardMetrics,
} from '../../utils/productCardContainerDetector';

interface ProductCardImagesManagerProps {
  desktopCardImage: string | null;
  mobileCardImage: string | null;
  fallbackProductImage?: string;
  productName?: string;
  onChange: (next: { desktopCardImage: string | null; mobileCardImage: string | null }) => void;
}

interface SlotMeta {
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  mimeType?: string;
  warning: string | null;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/jpg']);
const ALLOWED_EXT_RE = /\.(webp|png|jpe?g)$/i;

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readNaturalImageDimensions(url: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function buildClientRatioWarning(
  imgW: number | null,
  imgH: number | null,
  detected: DetectedProductCardBox | null,
  label: string,
): string | null {
  if (!imgW || !imgH || !detected || !detected.aspectRatio) return null;
  const imgRatio = imgW / imgH;
  const diff = Math.abs(imgRatio - detected.aspectRatio) / detected.aspectRatio;
  if (diff > 0.14) {
    return `Uploaded ${label} image is ${imgW}×${imgH} px (${formatAspectRatio(imgW, imgH)}), whereas the detected frame is ${Math.round(detected.width)}×${Math.round(detected.height)} px (${detected.aspectRatio.toFixed(2)}:1). Recommended export: ${detected.recommendedWidth}×${detected.recommendedHeight} px.`;
  }
  return null;
}

interface CardSlotProps {
  target: 'desktop' | 'mobile';
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  value: string | null;
  fallbackImage?: string;
  detected: DetectedProductCardBox | null;
  meta: SlotMeta;
  uploading: boolean;
  progress: number;
  errorMsg: string | null;
  onSelectFile: (file: File) => void;
  onRemove: () => void;
}

const ProductCardSlot: React.FC<CardSlotProps> = ({
  target,
  title,
  subtitle,
  icon,
  value,
  fallbackImage,
  detected,
  meta,
  uploading,
  progress,
  errorMsg,
  onSelectFile,
  onRemove,
}) => {
  const inputId = `product-card-${target}-upload`;
  const hasCustom = Boolean(value && value.trim() !== '');
  const activeUrl = value || fallbackImage || '';
  const containerAspect = detected?.aspectRatio
    ? `${detected.width} / ${detected.height}`
    : target === 'desktop'
      ? '10 / 11'
      : '900 / 737';

  const ratioWarning =
    meta.warning || buildClientRatioWarning(meta.width, meta.height, detected, target);

  return (
    <div className="border border-border rounded-xl p-4 bg-gray-50/70 space-y-3 flex flex-col">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
            <p className="text-[11px] text-text-secondary">{subtitle}</p>
          </div>
        </div>
        {hasCustom ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-3 w-3" /> Custom
          </span>
        ) : (
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            Using Fallback
          </span>
        )}
      </div>

      {/* Dynamically Detected Dimensions Info */}
      <div className="rounded-lg bg-white border border-border px-3 py-2 text-[11px] space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Recommended dimensions:</span>
          <strong className="font-mono text-text-primary">
            {detected
              ? `${detected.recommendedWidth} × ${detected.recommendedHeight} px`
              : 'Measuring storefront frame…'}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Detected container:</span>
          <span className="font-mono text-text-primary">
            {detected
              ? `${Math.round(detected.width)} × ${Math.round(detected.height)} px (${detected.aspectRatio.toFixed(2)}:1)`
              : 'Detecting…'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-secondary">Formats &amp; limit:</span>
          <span className="text-text-secondary">WebP, PNG, JPG, JPEG • Max 5 MB</span>
        </div>
      </div>

      {/* Live Preview matched to exact detected storefront frame */}
      <div className="flex justify-center py-1">
        <div
          className={`relative rounded-[7px] border border-[#d7dcd1] bg-[#e9efe3] overflow-hidden w-full ${
            target === 'mobile' ? 'max-w-[180px]' : 'max-w-[230px]'
          }`}
          style={{ aspectRatio: containerAspect }}
        >
          <span
            aria-hidden="true"
            className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-[5px] bg-[#e7d2a0] border border-[#c6a15b]/60 text-[#3c2d08] text-[9px] font-bold uppercase tracking-wider pointer-events-none"
          >
            Best Seller
          </span>
          {activeUrl ? (
            <img
              src={activeUrl}
              alt={`${target} product card preview`}
              className="w-full h-full object-contain object-center block"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-text-secondary px-3 text-center">
              No image set
            </div>
          )}
        </div>
      </div>

      {/* Uploaded image metadata */}
      {hasCustom && (
        <div className="rounded-lg bg-white border border-border px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2 text-text-secondary">
          <span>
            Image: <strong className="font-mono text-text-primary">{meta.width && meta.height ? `${meta.width} × ${meta.height} px` : 'Loaded'}</strong>
            {meta.width && meta.height ? ` (${formatAspectRatio(meta.width, meta.height)})` : ''}
          </span>
          {meta.sizeBytes ? (
            <span>
              Size: <strong className="font-mono text-text-primary">{formatBytes(meta.sizeBytes)}</strong>
            </span>
          ) : null}
        </div>
      )}

      {/* Upload Progress */}
      {uploading && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-primary font-medium">
            <span>Uploading {target} card image…</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-150"
              style={{ width: `${Math.max(5, progress)}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Message (preserves existing image) */}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Aspect Ratio Warning */}
      {!errorMsg && ratioWarning && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 flex items-start gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{ratioWarning}</span>
        </div>
      )}

      {/* Actions */}
      <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
        <label
          htmlFor={inputId}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
            uploading
              ? 'opacity-60 pointer-events-none border-border bg-gray-100 text-text-secondary'
              : 'cursor-pointer border-primary/40 bg-white text-primary hover:bg-primary/5'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          {hasCustom ? `Replace ${target === 'desktop' ? 'Desktop' : 'Mobile'} Image` : `Upload ${target === 'desktop' ? 'Desktop' : 'Mobile'} Image`}
          <input
            id={inputId}
            type="file"
            accept=".webp,.png,.jpg,.jpeg,image/webp,image/png,image/jpeg"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onSelectFile(file);
            }}
          />
        </label>

        {hasCustom && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploading}
            onClick={onRemove}
          >
            <Trash2 className="h-3.5 w-3.5 text-error mr-1" /> Remove
          </Button>
        )}
      </div>
    </div>
  );
};

export const ProductCardImagesManager: React.FC<ProductCardImagesManagerProps> = ({
  desktopCardImage,
  mobileCardImage,
  fallbackProductImage,
  onChange,
}) => {
  const [metrics, setMetrics] = useState<DetectedProductCardMetrics | null>(null);
  const [detecting, setDetecting] = useState(true);

  const [uploadingSlot, setUploadingSlot] = useState<{ desktop: boolean; mobile: boolean }>({
    desktop: false,
    mobile: false,
  });
  const [progressSlot, setProgressSlot] = useState<{ desktop: number; mobile: number }>({
    desktop: 0,
    mobile: 0,
  });
  const [errorSlot, setErrorSlot] = useState<{ desktop: string | null; mobile: string | null }>({
    desktop: null,
    mobile: null,
  });
  const [metaSlot, setMetaSlot] = useState<{ desktop: SlotMeta; mobile: SlotMeta }>({
    desktop: { width: null, height: null, sizeBytes: null, warning: null },
    mobile: { width: null, height: null, sizeBytes: null, warning: null },
  });

  const runDetection = async () => {
    setDetecting(true);
    try {
      const m = await detectProductCardContainers();
      setMetrics(m);
    } finally {
      setDetecting(false);
    }
  };

  useEffect(() => {
    let active = true;
    void detectProductCardContainers()
      .then((m) => {
        if (active) setMetrics(m);
      })
      .finally(() => {
        if (active) setDetecting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate natural image pixel dimensions asynchronously whenever URL changes
  useEffect(() => {
    if (!desktopCardImage) return;
    let active = true;
    void readNaturalImageDimensions(desktopCardImage).then((dims) => {
      if (!active || !dims) return;
      setMetaSlot((prev) => ({
        ...prev,
        desktop: { ...prev.desktop, width: dims.width, height: dims.height },
      }));
    });
    return () => {
      active = false;
    };
  }, [desktopCardImage]);

  useEffect(() => {
    if (!mobileCardImage) return;
    let active = true;
    void readNaturalImageDimensions(mobileCardImage).then((dims) => {
      if (!active || !dims) return;
      setMetaSlot((prev) => ({
        ...prev,
        mobile: { ...prev.mobile, width: dims.width, height: dims.height },
      }));
    });
    return () => {
      active = false;
    };
  }, [mobileCardImage]);

  const emptyMeta: SlotMeta = { width: null, height: null, sizeBytes: null, warning: null };
  const desktopMeta = desktopCardImage ? metaSlot.desktop : emptyMeta;
  const mobileMeta = mobileCardImage ? metaSlot.mobile : emptyMeta;

  const handleUpload = async (target: 'desktop' | 'mobile', file: File) => {
    setErrorSlot((prev) => ({ ...prev, [target]: null }));

    const validType = ALLOWED_TYPES.has(file.type.toLowerCase()) || ALLOWED_EXT_RE.test(file.name);
    if (!validType) {
      const msg = 'Unsupported file format. Please choose a WebP, PNG, JPG, or JPEG image.';
      setErrorSlot((prev) => ({ ...prev, [target]: msg }));
      toast.error(msg);
      return;
    }

    if (file.size > MAX_BYTES) {
      const msg = `File "${file.name}" is ${formatBytes(file.size)}, which exceeds the 5 MB maximum limit.`;
      setErrorSlot((prev) => ({ ...prev, [target]: msg }));
      toast.error(msg);
      return;
    }

    const detectedBox = target === 'desktop' ? metrics?.desktop ?? null : metrics?.mobile ?? null;
    setUploadingSlot((prev) => ({ ...prev, [target]: true }));
    setProgressSlot((prev) => ({ ...prev, [target]: 5 }));

    try {
      const mediaSvc = getMediaService();
      const uploadOptions = {
        folder: 'products' as const,
        target,
        targetWidth: detectedBox?.recommendedWidth,
        targetHeight: detectedBox?.recommendedHeight,
        onProgress: (pct: number) => setProgressSlot((prev) => ({ ...prev, [target]: pct })),
      };

      const res = mediaSvc.uploadDetailed
        ? await mediaSvc.uploadDetailed(file, uploadOptions)
        : { url: await mediaSvc.upload(file, uploadOptions), sizeBytes: file.size };

      const dims =
        res.width && res.height
          ? { width: res.width, height: res.height }
          : await readNaturalImageDimensions(res.url);

      setMetaSlot((prev) => ({
        ...prev,
        [target]: {
          width: dims?.width ?? null,
          height: dims?.height ?? null,
          sizeBytes: res.sizeBytes ?? file.size,
          mimeType: res.mimeType ?? file.type,
          warning: res.dimensionWarning ?? null,
        },
      }));

      onChange({
        desktopCardImage: target === 'desktop' ? res.url : desktopCardImage,
        mobileCardImage: target === 'mobile' ? res.url : mobileCardImage,
      });

      toast.success(`${target === 'desktop' ? 'Desktop' : 'Mobile'} product card image uploaded. Save product changes to apply.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Failed to upload ${target} card image.`;
      setErrorSlot((prev) => ({ ...prev, [target]: msg }));
      toast.error(msg);
      // Note: existing desktopCardImage / mobileCardImage preserved untouched on failure
    } finally {
      setUploadingSlot((prev) => ({ ...prev, [target]: false }));
      setProgressSlot((prev) => ({ ...prev, [target]: 0 }));
    }
  };

  return (
    <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold font-sans">Product Card Images — Desktop &amp; Mobile</h2>
          <p className="text-xs text-text-secondary">
            Dedicated responsive artwork for storefront product cards. Original product gallery images stay untouched for the product detail page.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={detecting}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void runDetection()}
        >
          Re-measure Frames
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <ProductCardSlot
          target="desktop"
          title="Desktop Product Image"
          subtitle="Used automatically on desktop & tablet product cards"
          icon={<Monitor className="h-4 w-4" />}
          value={desktopCardImage}
          fallbackImage={fallbackProductImage}
          detected={metrics?.desktop ?? null}
          meta={desktopMeta}
          uploading={uploadingSlot.desktop}
          progress={progressSlot.desktop}
          errorMsg={errorSlot.desktop}
          onSelectFile={(file) => void handleUpload('desktop', file)}
          onRemove={() => {
            setErrorSlot((prev) => ({ ...prev, desktop: null }));
            onChange({ desktopCardImage: null, mobileCardImage });
            toast.success('Desktop card image cleared. Save product to commit removal.');
          }}
        />

        <ProductCardSlot
          target="mobile"
          title="Mobile Product Image"
          subtitle="Used automatically on mobile viewports (≤ 700px) with badge clearance"
          icon={<Smartphone className="h-4 w-4" />}
          value={mobileCardImage}
          fallbackImage={fallbackProductImage}
          detected={metrics?.mobile ?? null}
          meta={mobileMeta}
          uploading={uploadingSlot.mobile}
          progress={progressSlot.mobile}
          errorMsg={errorSlot.mobile}
          onSelectFile={(file) => void handleUpload('mobile', file)}
          onRemove={() => {
            setErrorSlot((prev) => ({ ...prev, mobile: null }));
            onChange({ desktopCardImage, mobileCardImage: null });
            toast.success('Mobile card image cleared. Save product to commit removal.');
          }}
        />
      </div>
    </div>
  );
};
