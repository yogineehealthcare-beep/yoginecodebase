import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, FileText, RefreshCw, Sparkles, Star, Trash2, Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getMediaService } from '../../services';
import { HttpClientError } from '../../services/api/httpClient';
import type { MediaUploadOptions } from '../../services/contracts';
import { analyzeAndAdaptBannerImage, type BannerAdaptationAnalysis, cn } from '../../utils';

export interface FileUploadPreviewSpec {
  width: number;
  height: number;
  renderedWidth?: number;
  renderedHeight?: number;
  objectFit?: string;
  containerLabel?: string;
  tolerance?: number;
}

export interface FileUploadProps {
  label?: string;
  recommendedDimensionsLabel?: string;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  urls: string[];
  onChange: (urls: string[]) => void;
  onBackupOriginal?: (originalUrl: string) => void;
  onAnalysisChange?: (analysis: BannerAdaptationAnalysis | null) => void;
  backupUrl?: string | null;
  helperText?: string;
  isVideo?: boolean;
  isPdf?: boolean;
  folder?: MediaUploadOptions['folder'];
  target?: MediaUploadOptions['target'];
  placement?: MediaUploadOptions['placement'];
  previewSpec?: FileUploadPreviewSpec;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  label,
  recommendedDimensionsLabel,
  accept,
  multiple = true,
  maxFiles = 8,
  urls,
  onChange,
  onBackupOriginal,
  onAnalysisChange,
  backupUrl,
  helperText,
  isVideo = false,
  isPdf = false,
  folder,
  target,
  placement,
  previewSpec,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [applyingCorrection, setApplyingCorrection] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dimensionWarning, setDimensionWarning] = useState<string | null>(null);
  const [dimensionsByUrl, setDimensionsByUrl] = useState<Record<string, { width: number; height: number }>>({});
  const [adaptation, setAdaptation] = useState<BannerAdaptationAnalysis | null>(null);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);

  const resolvedAccept =
    accept ?? (isPdf ? 'application/pdf,.pdf' : isVideo ? 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov' : 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp');

  const resolvedHelperText =
    helperText ??
    (isPdf
      ? 'Uploaded to Yoginee server storage (PDF up to 10 MB).'
      : isVideo
        ? 'Uploaded to Yoginee server storage (MP4, WebM, MOV up to 30 MB).'
        : 'Uploaded to Yoginee server storage (PNG, JPG, JPEG, WebP up to 10 MB · Transparency preserved).');

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setDimensionWarning(null);

    const incoming = Array.from(fileList).slice(0, multiple ? Math.max(1, maxFiles - urls.length) : 1);
    const localObjectUrls: string[] = [];

    for (const file of incoming) {
      if (file.size <= 0) {
        const msg = `"${file.name}" is empty (0 bytes) and cannot be uploaded.`;
        setUploadError(msg);
        toast.error(msg);
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const mime = file.type.toLowerCase();
      if (isPdf) {
        if (ext !== 'pdf' || (mime && mime !== 'application/pdf' && mime !== 'application/x-pdf')) {
          const msg = `Unsupported file "${file.name}". Only PDF files are accepted.`;
          setUploadError(msg);
          toast.error(msg);
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          const msg = `"${file.name}" exceeds the 10 MB limit.`;
          setUploadError(msg);
          toast.error(msg);
          return;
        }
      } else if (isVideo) {
        if (!['mp4', 'webm', 'mov'].includes(ext)) {
          const msg = `Unsupported video "${file.name}". Only MP4, WebM, and MOV files are accepted.`;
          setUploadError(msg);
          toast.error(msg);
          return;
        }
        if (file.size > 30 * 1024 * 1024) {
          const msg = `"${file.name}" exceeds the 30 MB video size limit.`;
          setUploadError(msg);
          toast.error(msg);
          return;
        }
      } else {
        const allowedImageMimes = ['image/png', 'image/x-png', 'image/jpeg', 'image/pjpeg', 'image/webp'];
        if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext) && !allowedImageMimes.includes(mime)) {
          const msg = `Unsupported format "${file.name}". Please upload a PNG, JPG, JPEG, or WebP image.`;
          setUploadError(msg);
          toast.error(msg);
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          const msg = `"${file.name}" exceeds the 10 MB image size limit.`;
          setUploadError(msg);
          toast.error(msg);
          return;
        }
        localObjectUrls.push(URL.createObjectURL(file));
      }
    }

    if (localObjectUrls.length > 0) {
      setPendingPreviews(localObjectUrls);
    }
    setUploading(true);
    try {
      const media = getMediaService();
      const uploadedUrls: string[] = [];

      for (const file of incoming) {
        if (media.uploadDetailed) {
          const result = await media.uploadDetailed(file, {
            folder,
            target,
            placement,
            targetWidth: previewSpec?.width,
            targetHeight: previewSpec?.height,
          });
          uploadedUrls.push(result.url);
          if (result.width && result.height) {
            setDimensionsByUrl((prev) => ({ ...prev, [result.url]: { width: result.width!, height: result.height! } }));
          }
          if (result.dimensionWarning) {
            setDimensionWarning(result.dimensionWarning);
            toast(result.dimensionWarning, { icon: '⚠️', duration: 6000 });
          }
        } else {
          const url = await media.upload(file, { folder, target });
          uploadedUrls.push(url);
        }
      }

      if (multiple) {
        onChange([...urls, ...uploadedUrls].slice(0, maxFiles));
      } else {
        onChange(uploadedUrls.slice(0, 1));
      }
    } catch (err: unknown) {
      let msg = 'Upload failed: could not complete upload.';
      if (err instanceof HttpClientError) {
        const fieldMessages = err.errors
          ? Object.values(err.errors)
              .flat()
              .filter((m) => typeof m === 'string' && m.trim().length > 0)
          : [];
        msg = fieldMessages[0] || err.message || msg;
      } else if (err instanceof Error && err.message) {
        msg = err.message;
      }
      setUploadError(msg);
      toast.error(msg);
    } finally {
      localObjectUrls.forEach((u) => URL.revokeObjectURL(u));
      setPendingPreviews([]);
      setUploading(false);
    }
  };

  const removeAt = (idx: number) => {
    setDimensionWarning(null);
    setUploadError(null);
    onChange(urls.filter((_, i) => i !== idx));
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= urls.length) return;
    const copy = [...urls];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onChange(copy);
  };

  const makePrimary = (idx: number) => {
    if (idx === 0) return;
    const copy = [...urls];
    const [picked] = copy.splice(idx, 1);
    copy.unshift(picked);
    onChange(copy);
  };

  const recordImageNaturalDimensions = (url: string, img: HTMLImageElement) => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setDimensionsByUrl((prev) => {
        const existing = prev[url];
        if (existing && existing.width === img.naturalWidth && existing.height === img.naturalHeight) {
          return prev;
        }
        return { ...prev, [url]: { width: img.naturalWidth, height: img.naturalHeight } };
      });
    }
  };

  const evaluateSpecMatch = (dims?: { width: number; height: number }) => {
    if (!previewSpec || !dims || dims.width <= 0 || dims.height <= 0) return null;
    const actualRatio = dims.width / dims.height;
    const expectedRatio = previewSpec.width / previewSpec.height;
    const tolerance = previewSpec.tolerance ?? 0.14;
    const ratioDiff = Math.abs(actualRatio - expectedRatio) / expectedRatio;
    const isLowRes = dims.width < previewSpec.width * 0.55 || dims.height < previewSpec.height * 0.55;
    const isRatioMismatch = ratioDiff > tolerance;
    return {
      actualRatio,
      expectedRatio,
      matches: !isRatioMismatch && !isLowRes,
      isRatioMismatch,
      isLowRes,
      message: isRatioMismatch
        ? `Aspect ratio mismatch: image is ${dims.width}×${dims.height} px (${actualRatio.toFixed(2)}:1), while this container uses ${previewSpec.width}×${previewSpec.height} px (${expectedRatio.toFixed(2)}:1).`
        : isLowRes
          ? `Low resolution: image is ${dims.width}×${dims.height} px; recommended ${previewSpec.width}×${previewSpec.height} px for sharp rendering.`
          : `Matches container aspect ratio (${dims.width}×${dims.height} px · ${actualRatio.toFixed(2)}:1).`,
    };
  };

  // Automatically inspect & prepare adapted background-extended preview when previewSpec is provided
  const primaryImageUrl = !isVideo && !isPdf && previewSpec && urls[0] ? urls[0] : null;
  const specWidth = previewSpec?.width ?? 0;
  const specHeight = previewSpec?.height ?? 0;

  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | undefined;

    if (!primaryImageUrl || specWidth <= 0 || specHeight <= 0) {
      setAdaptation(null);
      onAnalysisChange?.(null);
      return;
    }

    void analyzeAndAdaptBannerImage(
      primaryImageUrl,
      specWidth,
      specHeight,
      primaryImageUrl.toLowerCase().endsWith('.jpg') || primaryImageUrl.toLowerCase().endsWith('.jpeg')
        ? 'image/jpeg'
        : 'image/png',
    )
      .then((res) => {
        if (cancelled) {
          if (res.adaptedPreviewUrl) URL.revokeObjectURL(res.adaptedPreviewUrl);
          return;
        }
        objectUrlToRevoke = res.adaptedPreviewUrl;
        setAdaptation(res);
        onAnalysisChange?.(res);
      })
      .catch(() => {
        if (!cancelled) {
          setAdaptation(null);
          onAnalysisChange?.(null);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryImageUrl, specWidth, specHeight]);

  const handleApplyAdaptedVersion = async () => {
    if (!adaptation?.adaptedBlob || !primaryImageUrl) return;
    setApplyingCorrection(true);
    setUploadError(null);
    try {
      const ext = adaptation.adaptedBlob.type === 'image/jpeg' ? 'jpg' : 'png';
      const file = new File([adaptation.adaptedBlob], `adapted-${target || 'banner'}-${Date.now()}.${ext}`, {
        type: adaptation.adaptedBlob.type || 'image/png',
      });
      const media = getMediaService();
      const uploaded = media.uploadDetailed
        ? await media.uploadDetailed(file, {
            folder,
            target,
            placement,
            targetWidth: specWidth,
            targetHeight: specHeight,
          })
        : { url: await media.upload(file, { folder, target, placement }) };

      if (!backupUrl) {
        onBackupOriginal?.(primaryImageUrl);
      }
      onChange([uploaded.url]);
      toast.success('Adapted banner applied and original file preserved as backup.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save adapted image.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setApplyingCorrection(false);
    }
  };

  return (
    <div className="space-y-3">
      {(label || recommendedDimensionsLabel) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {label && <label className="block text-sm font-medium text-text-primary">{label}</label>}
          {recommendedDimensionsLabel && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-mono font-semibold">
              {recommendedDimensionsLabel}
            </span>
          )}
        </div>
      )}

      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          'border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors',
          dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/60 bg-gray-50/60',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={resolvedAccept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <Upload className="h-7 w-7 mx-auto text-primary mb-2" />
        <p className="text-sm font-medium text-text-primary">
          {uploading ? 'Uploading to Yoginee server...' : 'Tap to choose or drag & drop here'}
        </p>
        <p className="text-xs text-text-secondary mt-1">{resolvedHelperText}</p>
      </div>

      {uploadError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{uploadError}</span>
        </div>
      )}

      {dimensionWarning && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{dimensionWarning}</span>
        </div>
      )}

      {pendingPreviews.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {pendingPreviews.map((pUrl, idx) => (
            <div
              key={`pending-${idx}`}
              className="relative rounded-lg border border-dashed border-primary overflow-hidden bg-[linear-gradient(45deg,#f3f4f6_25%,transparent_25%,transparent_75%,#f3f4f6_75%),linear-gradient(45deg,#f3f4f6_25%,transparent_25%,transparent_75%,#f3f4f6_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]"
            >
              <img src={pUrl} alt="Uploading preview" className="w-full h-28 object-contain opacity-80" />
              <span className="absolute bottom-1.5 left-1.5 bg-black/75 text-white text-[10px] px-2 py-0.5 rounded-full">
                Uploading…
              </span>
            </div>
          ))}
        </div>
      )}

      {urls.length > 0 && (
        <div
          className={cn(
            previewSpec && !multiple
              ? 'space-y-3'
              : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3',
          )}
        >
          {urls.map((url, idx) => {
            const dims = dimensionsByUrl[url];
            const specEval = evaluateSpecMatch(dims);

            if (previewSpec && !isVideo && !isPdf) {
              return (
                <div
                  key={`${idx}-${url.slice(0, 24)}`}
                  className="rounded-xl border border-border bg-white overflow-hidden space-y-2.5 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
                    <span className="font-medium text-text-primary">
                      {previewSpec.containerLabel || 'Container Preview'}
                    </span>
                    {dims && (
                      <span className="font-mono font-semibold text-text-primary">
                        {dims.width} × {dims.height} px ({(dims.width / dims.height).toFixed(2)}:1)
                      </span>
                    )}
                  </div>

                  {/* Container-matched aspect-ratio frame preserving full artwork */}
                  <div className="w-full rounded-lg border border-border bg-[#eae5dc] overflow-hidden flex items-center justify-center">
                    <div
                      className="w-full flex items-center justify-center overflow-hidden"
                      style={{
                        aspectRatio: `${previewSpec.width} / ${previewSpec.height}`,
                        maxHeight: '220px',
                      }}
                    >
                      <img
                        src={url}
                        alt={`Upload ${idx + 1}`}
                        onLoad={(e) => recordImageNaturalDimensions(url, e.currentTarget)}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>

                  {specEval && (
                    <div
                      className={cn(
                        'flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs',
                        specEval.matches
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-amber-200 bg-amber-50 text-amber-900',
                      )}
                    >
                      {specEval.matches ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                      )}
                      <span>{specEval.message}</span>
                    </div>
                  )}

                  {previewSpec.renderedWidth && previewSpec.renderedHeight && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary bg-bg-cream/60 rounded-md px-2.5 py-1.5 border border-border/60">
                      <span>
                        Detected Container: <strong className="font-mono text-text-primary">{Math.round(previewSpec.renderedWidth)} × {Math.round(previewSpec.renderedHeight)} px</strong>{' '}
                        ({(previewSpec.renderedWidth / previewSpec.renderedHeight).toFixed(2)}:1)
                      </span>
                      <span>
                        Recommended: <strong className="font-mono text-text-primary">{previewSpec.width} × {previewSpec.height} px</strong>
                      </span>
                    </div>
                  )}

                  {idx === 0 && adaptation?.status === 'adapted' && adaptation.adaptedPreviewUrl && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-900">
                          <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                          Auto-Corrected Preview (Seamless Background Extension)
                        </span>
                        <span className="font-mono font-semibold text-emerald-900">
                          {adaptation.adaptedWidth} × {adaptation.adaptedHeight} px ({adaptation.adaptedRatio?.toFixed(2)}:1)
                        </span>
                      </div>
                      <div className="w-full rounded-md border border-emerald-200 bg-[#eae5dc] overflow-hidden flex items-center justify-center">
                        <div
                          className="w-full flex items-center justify-center overflow-hidden"
                          style={{
                            aspectRatio: `${previewSpec.width} / ${previewSpec.height}`,
                            maxHeight: '190px',
                          }}
                        >
                          <img
                            src={adaptation.adaptedPreviewUrl}
                            alt="Auto-corrected banner preview"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-emerald-900 leading-snug">{adaptation.reason}</p>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleApplyAdaptedVersion()}
                          disabled={applyingCorrection}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-medium hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {applyingCorrection ? 'Applying...' : 'Apply Corrected Version (Keep Backup)'}
                        </button>
                      </div>
                    </div>
                  )}

                  {idx === 0 && adaptation?.status === 'needs_manual_composition' && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-950 space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                        <span>Flagged for Manual Composition</span>
                      </div>
                      <p className="text-[11px] leading-snug">{adaptation.reason}</p>
                    </div>
                  )}

                  {backupUrl && (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-gray-50 px-2.5 py-1.5 text-[11px] text-text-secondary">
                      <span>Original uploaded file is preserved as backup.</span>
                      <a
                        href={backupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-primary underline shrink-0"
                      >
                        View Original
                      </a>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border text-xs font-medium text-text-primary hover:bg-gray-50 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Replace Image
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAt(idx)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-red-200 text-xs font-medium text-error hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            }

            return (
            <div
              key={`${idx}-${url.slice(0, 24)}`}
              className={cn(
                'relative rounded-lg border overflow-hidden bg-white group',
                idx === 0 && !isVideo ? 'border-primary ring-2 ring-primary/20' : 'border-border',
              )}
            >
              {isPdf || url.toLowerCase().endsWith('.pdf') ? (
                <div className="h-28 flex flex-col items-center justify-center bg-amber-50/70 px-3 text-center gap-1.5">
                  <FileText className="h-7 w-7 text-primary shrink-0" />
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-medium text-primary underline truncate max-w-full"
                    onClick={(e) => e.stopPropagation()}
                  >
                    View PDF Document
                  </a>
                </div>
              ) : isVideo ? (
                <video src={url} controls className="w-full h-28 object-cover bg-black" />
              ) : (
                <div className="w-full h-28 bg-[linear-gradient(45deg,#f3f4f6_25%,transparent_25%,transparent_75%,#f3f4f6_75%),linear-gradient(45deg,#f3f4f6_25%,transparent_25%,transparent_75%,#f3f4f6_75%)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]">
                  <img
                    src={url}
                    alt={`Upload ${idx + 1}`}
                    onLoad={(e) => recordImageNaturalDimensions(url, e.currentTarget)}
                    className="w-full h-28 object-contain"
                  />
                </div>
              )}

              {idx === 0 && !isVideo && !isPdf && (
                <span className="absolute top-1.5 left-1.5 bg-primary text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                  Primary
                </span>
              )}
              {dims && (
                <span className="absolute top-1.5 right-1.5 bg-black/75 text-white text-[10px] font-mono px-1.5 py-0.5 rounded">
                  {dims.width}×{dims.height}
                </span>
              )}

              <div className="flex items-center justify-between gap-1 p-1.5 bg-gray-50 border-t border-border">
                <div className="flex items-center gap-1">
                  {multiple && urls.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        title="Move left"
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === urls.length - 1}
                        title="Move right"
                        className="p-1 rounded hover:bg-gray-200 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      {!isVideo && idx !== 0 && (
                        <button
                          type="button"
                          onClick={() => makePrimary(idx)}
                          title="Set as primary image"
                          className="p-1 rounded hover:bg-amber-100 text-gold cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  title="Remove"
                  className="p-1 rounded hover:bg-red-100 text-error cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
