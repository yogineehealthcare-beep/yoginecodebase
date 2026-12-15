import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Image as ImageIcon,
  RefreshCw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getMediaService } from '../../services';
import type { ProductMediaItem } from '../../types';
import { cn, generateId, syncProductMediaPayload } from '../../utils';

export interface ProductMediaManagerProps {
  items: ProductMediaItem[];
  onChange: (items: ProductMediaItem[]) => void;
}

const ACCEPTED_MEDIA =
  'image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov';

export const ProductMediaManager: React.FC<ProductMediaManagerProps> = ({ items, onChange }) => {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetIdRef = useRef<string | null>(null);

  const [draggingZone, setDraggingZone] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const commit = (next: ProductMediaItem[]) => {
    onChange(syncProductMediaPayload(next).mediaItems);
  };

  const uploadSingleFile = async (file: File): Promise<ProductMediaItem> => {
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
    const mediaSvc = getMediaService();
    const url = mediaSvc.uploadDetailed
      ? (await mediaSvc.uploadDetailed(file, { folder: 'products' })).url
      : await mediaSvc.upload(file, { folder: 'products' });

    return {
      id: `pm-${generateId().slice(0, 8)}`,
      type: isVideo ? 'video' : 'image',
      url,
      sortOrder: items.length,
      isEnabled: true,
      isPrimary: false,
    };
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setUploadError(null);

    try {
      const uploaded: ProductMediaItem[] = [];
      for (const file of Array.from(fileList)) {
        const entry = await uploadSingleFile(file);
        uploaded.push({ ...entry, sortOrder: items.length + uploaded.length });
      }
      commit([...items, ...uploaded]);
      toast.success(
        uploaded.length === 1
          ? `Uploaded 1 ${uploaded[0].type} item`
          : `Uploaded ${uploaded.length} media files`,
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Media upload failed. Check file format (JPG/PNG/WebP/MP4/WebM/MOV) and size limits.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceFile = async (fileList: FileList | null) => {
    const targetId = replaceTargetIdRef.current;
    replaceTargetIdRef.current = null;
    if (!targetId || !fileList || fileList.length === 0) return;

    setUploading(true);
    setUploadError(null);
    try {
      const nextMedia = await uploadSingleFile(fileList[0]);
      commit(
        items.map((item) =>
          item.id === targetId
            ? {
                ...item,
                type: nextMedia.type,
                url: nextMedia.url,
                isPrimary: nextMedia.type === 'image' ? item.isPrimary : false,
              }
            : item,
        ),
      );
      toast.success('Media item replaced');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to replace media file.';
      setUploadError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    commit(copy);
  };

  const handleCardDrop = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      return;
    }
    const copy = [...items];
    const [moved] = copy.splice(dragIdx, 1);
    copy.splice(targetIdx, 0, moved);
    setDragIdx(null);
    commit(copy);
  };

  const toggleEnabled = (id: string) => {
    commit(
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              isEnabled: !item.isEnabled,
              isPrimary: !item.isEnabled ? item.isPrimary : false,
            }
          : item,
      ),
    );
  };

  const setPrimaryImage = (id: string) => {
    commit(
      items.map((item) => ({
        ...item,
        isEnabled: item.id === id ? true : item.isEnabled,
        isPrimary: item.id === id && item.type === 'image',
      })),
    );
  };

  const removeItem = (id: string) => {
    commit(items.filter((item) => item.id !== id));
  };

  const imageCount = items.filter((i) => i.type === 'image' && i.isEnabled).length;
  const videoCount = items.filter((i) => i.type === 'video' && i.isEnabled).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold font-sans">Ordered Product Media Gallery</h2>
          <p className="text-xs text-text-secondary">
            Upload multiple images and videos, drag cards or use arrows to set gallery playback sequence, choose the primary thumbnail, or temporarily hide items.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <span className="px-2.5 py-1 rounded-full bg-surface-muted border border-border font-medium">
            {imageCount} active image{imageCount === 1 ? '' : 's'} · {videoCount} active video{videoCount === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Multi-file Drop Zone */}
      <div
        onClick={() => uploadInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingZone(true);
        }}
        onDragLeave={() => setDraggingZone(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingZone(false);
          void handleUploadFiles(e.dataTransfer.files);
        }}
        className={cn(
          'border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors',
          draggingZone
            ? 'border-primary bg-primary/5'
            : 'border-border hover:border-primary/60 bg-gray-50/70',
        )}
      >
        <input
          ref={uploadInputRef}
          type="file"
          accept={ACCEPTED_MEDIA}
          multiple
          className="hidden"
          onChange={(e) => {
            void handleUploadFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept={ACCEPTED_MEDIA}
          className="hidden"
          onChange={(e) => {
            void handleReplaceFile(e.target.files);
            e.target.value = '';
          }}
        />
        <Upload className="h-6 w-6 mx-auto text-primary mb-2" />
        <p className="text-sm font-medium text-text-primary">
          {uploading
            ? 'Uploading media to Yoginee server…'
            : 'Tap to add product images & videos, or drag & drop here'}
        </p>
        <p className="text-xs text-text-secondary mt-1">
          Supports multiple JPEG, PNG, WebP images (up to 10 MB each) and MP4, WebM, MOV videos (up to 30 MB each).
        </p>
      </div>

      {uploadError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{uploadError}</span>
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
          {items.map((item, idx) => (
            <div
              key={item.id}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleCardDrop(idx)}
              className={cn(
                'rounded-xl border overflow-hidden bg-white transition-all flex flex-col',
                item.isPrimary
                  ? 'border-primary ring-2 ring-primary/20'
                  : 'border-border',
                !item.isEnabled && 'opacity-60 bg-gray-50',
                dragIdx === idx && 'opacity-50 scale-[0.98]',
              )}
            >
              {/* Media Preview */}
              <div className="relative h-40 bg-[#f5f0e5] flex items-center justify-center overflow-hidden">
                {item.type === 'video' ? (
                  <video
                    src={item.url}
                    controls
                    muted
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <img
                    src={item.url}
                    alt={`Product gallery item ${idx + 1}`}
                    className="w-full h-full object-contain p-2"
                  />
                )}

                <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center gap-1 bg-black/75 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    <GripVertical className="h-3 w-3" /> #{idx + 1}
                  </span>
                  <span className="inline-flex items-center gap-1 bg-white/95 text-text-primary text-[10px] font-semibold px-2 py-0.5 rounded-full border border-border">
                    {item.type === 'video' ? (
                      <>
                        <Film className="h-3 w-3" /> Video
                      </>
                    ) : (
                      <>
                        <ImageIcon className="h-3 w-3" /> Image
                      </>
                    )}
                  </span>
                </div>

                {item.isPrimary && item.isEnabled && (
                  <span className="absolute bottom-2 left-2 bg-primary text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    Primary Thumbnail
                  </span>
                )}
                {!item.isEnabled && (
                  <span className="absolute bottom-2 right-2 bg-gray-800 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    Disabled
                  </span>
                )}
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center justify-between gap-1 px-2.5 py-2 bg-gray-50 border-t border-border">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    title="Move earlier in gallery"
                    aria-label={`Move media item ${idx + 1} earlier`}
                    className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    title="Move later in gallery"
                    aria-label={`Move media item ${idx + 1} later`}
                    className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {item.type === 'image' && (
                    <button
                      type="button"
                      onClick={() => setPrimaryImage(item.id)}
                      title={item.isPrimary ? 'Primary card thumbnail' : 'Set as primary thumbnail'}
                      aria-label={`Set item ${idx + 1} as primary thumbnail`}
                      className={cn(
                        'p-1.5 rounded cursor-pointer',
                        item.isPrimary ? 'bg-amber-100 text-amber-700' : 'hover:bg-amber-100 text-text-secondary',
                      )}
                    >
                      <Star className="h-3.5 w-3.5" fill={item.isPrimary ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleEnabled(item.id)}
                    title={item.isEnabled ? 'Disable (hide on storefront)' : 'Enable on storefront'}
                    aria-label={item.isEnabled ? `Disable media item ${idx + 1}` : `Enable media item ${idx + 1}`}
                    className="p-1.5 rounded hover:bg-gray-200 cursor-pointer text-text-secondary"
                  >
                    {item.isEnabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      replaceTargetIdRef.current = item.id;
                      replaceInputRef.current?.click();
                    }}
                    title="Replace file"
                    aria-label={`Replace media item ${idx + 1}`}
                    className="p-1.5 rounded hover:bg-gray-200 cursor-pointer text-text-secondary"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    title="Remove media item"
                    aria-label={`Remove media item ${idx + 1}`}
                    className="p-1.5 rounded hover:bg-red-100 text-error cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
