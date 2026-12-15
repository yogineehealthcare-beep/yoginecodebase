import React, { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit,
  Eye,
  Layers,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { AdvertisementSlider } from '../../components/home';
import {
  Badge, Button, ConfirmDialog, FileUpload, Input, Modal, Select, Textarea,
} from '../../components/ui';
import { getAdminBannerService, getMediaService } from '../../services';
import type { Banner, BannerMediaType, BannerPlacement } from '../../types';
import {
  analyzeAndAdaptBannerImage,
  detectLiveBannerContainerSpecs,
  type BannerAdaptationAnalysis,
  type DetectedBannerSpecMap,
  type DetectedContainerDimensions,
} from '../../utils';

interface VariantAdaptationSummary {
  status: BannerAdaptationAnalysis['status'];
  originalWidth: number;
  originalHeight: number;
  originalRatio: number;
  targetWidth: number;
  targetHeight: number;
  targetRatio: number;
  adaptedWidth?: number;
  adaptedHeight?: number;
  adaptedRatio?: number;
  hadBlankPanels: boolean;
  needsManualComposition: boolean;
  reason: string;
}

function toAdaptationSummary(analysis: BannerAdaptationAnalysis): VariantAdaptationSummary {
  return {
    status: analysis.status,
    originalWidth: analysis.originalWidth,
    originalHeight: analysis.originalHeight,
    originalRatio: Number(analysis.originalRatio.toFixed(3)),
    targetWidth: analysis.targetWidth,
    targetHeight: analysis.targetHeight,
    targetRatio: Number(analysis.targetRatio.toFixed(3)),
    adaptedWidth: analysis.adaptedWidth,
    adaptedHeight: analysis.adaptedHeight,
    adaptedRatio: analysis.adaptedRatio ? Number(analysis.adaptedRatio.toFixed(3)) : undefined,
    hadBlankPanels: analysis.hadBlankPanels,
    needsManualComposition: analysis.needsManualComposition,
    reason: analysis.reason,
  };
}

function formatSpecContainerLabel(spec: DetectedContainerDimensions): string {
  return `${Math.round(spec.renderedWidth)} × ${Math.round(spec.renderedHeight)} px · ${spec.breakpointLabel} (${spec.objectFit})`;
}

export const BannersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activePlacement, setActivePlacement] = useState<BannerPlacement>('banner_1');
  const [detectedSpecs, setDetectedSpecs] = useState<DetectedBannerSpecMap | null>(null);
  const [detectingSpecs, setDetectingSpecs] = useState(true);
  const [batchAuditing, setBatchAuditing] = useState(false);
  const [auditProgress, setAuditProgress] = useState<string | null>(null);

  const runLiveDetection = useCallback(async () => {
    setDetectingSpecs(true);
    try {
      const specs = await detectLiveBannerContainerSpecs();
      setDetectedSpecs(specs);
      return specs;
    } catch {
      return null;
    } finally {
      setDetectingSpecs(false);
    }
  }, []);

  useEffect(() => {
    void runLiveDetection();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void runLiveDetection();
      }, 280);
    };
    window.addEventListener('resize', onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [runLiveDetection]);

  const { data: allBanners = [] } = useQuery({
    queryKey: ['admin', 'banners'],
    queryFn: () => getAdminBannerService().getAll(),
  });

  const banners = allBanners
    .filter((b) => (b.placement || 'banner_1') === activePlacement)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const [modalOpen, setModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [editing, setEditing] = useState<Banner | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);

  const [placement, setPlacement] = useState<BannerPlacement>('banner_1');
  const [mediaType, setMediaType] = useState<BannerMediaType>('image');
  const [title, setTitle] = useState('');
  const [subheading, setSubheading] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [posterImage, setPosterImage] = useState('');
  const [focalPoint, setFocalPoint] = useState('center center');
  const [indexCaption, setIndexCaption] = useState('NATURE MEETS NURTURE');
  const [durationSeconds, setDurationSeconds] = useState(7);
  const [detectedVideoDuration, setDetectedVideoDuration] = useState<number | null>(null);
  const [buttonText, setButtonText] = useState('Discover the collection');
  const [buttonLink, setButtonLink] = useState('/shop');
  const [secondaryButtonText, setSecondaryButtonText] = useState('');
  const [secondaryButtonLink, setSecondaryButtonLink] = useState('');
  const [desktopImages, setDesktopImages] = useState<string[]>([]);
  const [mobileImages, setMobileImages] = useState<string[]>([]);
  const [desktopBackupImage, setDesktopBackupImage] = useState<string | null>(null);
  const [mobileBackupImage, setMobileBackupImage] = useState<string | null>(null);
  const [desktopAnalysis, setDesktopAnalysis] = useState<BannerAdaptationAnalysis | null>(null);
  const [mobileAnalysis, setMobileAnalysis] = useState<BannerAdaptationAnalysis | null>(null);
  const [savedAdaptationReport, setSavedAdaptationReport] = useState<Record<string, unknown> | null>(null);
  const [isActive, setIsActive] = useState(true);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
    await queryClient.invalidateQueries({ queryKey: ['banners'] });
  };

  const openCreate = () => {
    setEditing(null);
    setPlacement(activePlacement);
    setMediaType('image');
    setTitle('');
    setSubheading('');
    setSubtitle('');
    setDescription('');
    setVideoUrl('');
    setPosterImage('');
    setFocalPoint('center center');
    setIndexCaption('NATURE MEETS NURTURE');
    setDurationSeconds(7);
    setDetectedVideoDuration(null);
    setButtonText('');
    setButtonLink(activePlacement === 'banner_1' ? '/shop' : '/product/yoginee-bhringa-hair-oil-100ml');
    setSecondaryButtonText('');
    setSecondaryButtonLink('');
    setDesktopImages([]);
    setMobileImages([]);
    setDesktopBackupImage(null);
    setMobileBackupImage(null);
    setDesktopAnalysis(null);
    setMobileAnalysis(null);
    setSavedAdaptationReport(null);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (b: Banner) => {
    setEditing(b);
    setPlacement(b.placement || 'banner_1');
    setMediaType(b.mediaType || 'image');
    setTitle(b.title?.trim() === '.' ? '' : (b.title || ''));
    setSubheading(b.subheading || '');
    setSubtitle(b.subtitle || '');
    setDescription(b.description || '');
    setVideoUrl(b.videoUrl || '');
    setPosterImage(b.posterImage || '');
    setFocalPoint(b.focalPoint || 'center center');
    setIndexCaption(b.indexCaption || 'NATURE MEETS NURTURE');
    setDurationSeconds(b.durationSeconds ?? 7);
    setDetectedVideoDuration(null);
    setButtonText(b.buttonText || '');
    setButtonLink(b.buttonLink || '/shop');
    setSecondaryButtonText(b.secondaryButtonText || '');
    setSecondaryButtonLink(b.secondaryButtonLink || '');
    setDesktopImages(b.desktopImage ? [b.desktopImage] : []);
    setMobileImages(b.mobileImage ? [b.mobileImage] : []);
    setDesktopBackupImage(b.desktopBackupImage || null);
    setMobileBackupImage(b.mobileBackupImage || null);
    setDesktopAnalysis(null);
    setMobileAnalysis(null);
    setSavedAdaptationReport(b.adaptationReport || null);
    setIsActive(b.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buttonLink.trim()) {
      return toast.error('Redirect URL is required');
    }
    const effectiveTitle = title.trim() === '.' ? '' : title.trim();
    const svc = getAdminBannerService();
    const resolvedDesktop =
      desktopImages[0] ?? (posterImage.trim() || '/assets/banners/campaign-brand-hero-desktop.webp');
    const resolvedMobile =
      mobileImages[0] ?? (desktopImages[0] ? desktopImages[0] : posterImage.trim() || '/assets/banners/campaign-brand-hero-mobile.webp');

    const nextReport: Record<string, unknown> = {
      ...(savedAdaptationReport || {}),
      detectedAt: new Date().toISOString(),
      ...(desktopAnalysis ? { desktop: toAdaptationSummary(desktopAnalysis) } : {}),
      ...(mobileAnalysis ? { mobile: toAdaptationSummary(mobileAnalysis) } : {}),
    };

    const payload = {
      placement,
      mediaType,
      title: effectiveTitle,
      subheading: subheading.trim(),
      subtitle: subtitle.trim(),
      description: description.trim(),
      videoUrl: videoUrl.trim() || undefined,
      posterImage: posterImage.trim() || undefined,
      focalPoint: focalPoint || 'center center',
      indexCaption: indexCaption.trim() || undefined,
      durationSeconds: Math.max(2, Math.min(120, Number(durationSeconds) || 7)),
      buttonText: buttonText.trim(),
      buttonLink: buttonLink.trim(),
      secondaryButtonText: secondaryButtonText.trim() || undefined,
      secondaryButtonLink: secondaryButtonLink.trim() || undefined,
      desktopImage: resolvedDesktop,
      mobileImage: resolvedMobile,
      desktopBackupImage: desktopBackupImage || undefined,
      mobileBackupImage: mobileBackupImage || undefined,
      adaptationReport: desktopAnalysis || mobileAnalysis || savedAdaptationReport ? nextReport : undefined,
      sortOrder: editing?.sortOrder ?? banners.length + 1,
      isActive,
    };

    try {
      if (editing) {
        await svc.update(editing.id, payload);
        toast.success('Banner updated');
      } else {
        await svc.create(payload);
        toast.success('Banner created');
      }
      setModalOpen(false);
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save banner');
    }
  };

  const handleAuditAndCorrectAll = async () => {
    const specs = detectedSpecs || (await runLiveDetection());
    if (!specs) {
      toast.error('Could not detect rendered banner container dimensions.');
      return;
    }

    const imageBanners = allBanners.filter((b) => (b.mediaType || 'image') === 'image');
    if (imageBanners.length === 0) {
      toast('No image banners found to audit.');
      return;
    }

    setBatchAuditing(true);
    let adaptedCount = 0;
    let flaggedCount = 0;
    let matchedCount = 0;

    try {
      const svc = getAdminBannerService();
      const media = getMediaService();

      for (let idx = 0; idx < imageBanners.length; idx += 1) {
        const b = imageBanners[idx];
        const bPlacement = (b.placement || 'banner_1') as BannerPlacement;
        const pSpec = specs[bPlacement];
        setAuditProgress(`Inspecting slide ${idx + 1} of ${imageBanners.length}...`);

        let nextDesktop = b.desktopImage;
        let nextDesktopBackup = b.desktopBackupImage || null;
        let nextMobile = b.mobileImage;
        let nextMobileBackup = b.mobileBackupImage || null;
        let changed = false;

        const sourceDesktop = b.desktopBackupImage || b.desktopImage;
        const desktopMime = sourceDesktop.toLowerCase().endsWith('.jpg') || sourceDesktop.toLowerCase().endsWith('.jpeg')
          ? 'image/jpeg'
          : 'image/png';
        const dRes = sourceDesktop
          ? await analyzeAndAdaptBannerImage(
              sourceDesktop,
              pSpec.desktop.recommendedWidth,
              pSpec.desktop.recommendedHeight,
              desktopMime,
            )
          : null;

        if (dRes) {
          if (dRes.status === 'adapted' && dRes.adaptedBlob) {
            const existingDesktop = (b.adaptationReport?.desktop as VariantAdaptationSummary | undefined);
            const alreadyAppliedSameTarget =
              Boolean(b.desktopBackupImage) &&
              existingDesktop?.status === 'adapted' &&
              existingDesktop?.targetWidth === dRes.targetWidth &&
              existingDesktop?.targetHeight === dRes.targetHeight &&
              existingDesktop?.adaptedWidth === dRes.adaptedWidth &&
              existingDesktop?.adaptedHeight === dRes.adaptedHeight;

            if (!alreadyAppliedSameTarget) {
              const ext = dRes.adaptedBlob.type === 'image/jpeg' ? 'jpg' : 'png';
              const file = new File([dRes.adaptedBlob], `adapted-desktop-${b.id}-${Date.now()}.${ext}`, {
                type: dRes.adaptedBlob.type || 'image/png',
              });
              const uploaded = media.uploadDetailed
                ? await media.uploadDetailed(file, {
                    folder: 'banners',
                    target: 'desktop',
                    placement: bPlacement,
                    targetWidth: pSpec.desktop.recommendedWidth,
                    targetHeight: pSpec.desktop.recommendedHeight,
                  })
                : { url: await media.upload(file, { folder: 'banners', target: 'desktop', placement: bPlacement }) };
              if (!nextDesktopBackup) {
                nextDesktopBackup = b.desktopImage;
              }
              nextDesktop = uploaded.url;
              changed = true;
              adaptedCount += 1;
            }
          } else if (dRes.status === 'needs_manual_composition') {
            flaggedCount += 1;
          } else {
            matchedCount += 1;
          }
        }

        const sourceMobile = b.mobileBackupImage || b.mobileImage;
        const mobileMime = sourceMobile.toLowerCase().endsWith('.jpg') || sourceMobile.toLowerCase().endsWith('.jpeg')
          ? 'image/jpeg'
          : 'image/png';
        const mRes = sourceMobile
          ? await analyzeAndAdaptBannerImage(
              sourceMobile,
              pSpec.mobile.recommendedWidth,
              pSpec.mobile.recommendedHeight,
              mobileMime,
            )
          : null;

        if (mRes) {
          if (mRes.status === 'adapted' && mRes.adaptedBlob) {
            const existingMobile = (b.adaptationReport?.mobile as VariantAdaptationSummary | undefined);
            const alreadyAppliedSameTarget =
              Boolean(b.mobileBackupImage) &&
              existingMobile?.status === 'adapted' &&
              existingMobile?.targetWidth === mRes.targetWidth &&
              existingMobile?.targetHeight === mRes.targetHeight &&
              existingMobile?.adaptedWidth === mRes.adaptedWidth &&
              existingMobile?.adaptedHeight === mRes.adaptedHeight;

            if (!alreadyAppliedSameTarget) {
              const ext = mRes.adaptedBlob.type === 'image/jpeg' ? 'jpg' : 'png';
              const file = new File([mRes.adaptedBlob], `adapted-mobile-${b.id}-${Date.now()}.${ext}`, {
                type: mRes.adaptedBlob.type || 'image/png',
              });
              const uploaded = media.uploadDetailed
                ? await media.uploadDetailed(file, {
                    folder: 'banners',
                    target: 'mobile',
                    placement: bPlacement,
                    targetWidth: pSpec.mobile.recommendedWidth,
                    targetHeight: pSpec.mobile.recommendedHeight,
                  })
                : { url: await media.upload(file, { folder: 'banners', target: 'mobile', placement: bPlacement }) };
              if (!nextMobileBackup) {
                nextMobileBackup = b.mobileImage;
              }
              nextMobile = uploaded.url;
              changed = true;
              adaptedCount += 1;
            }
          } else if (mRes.status === 'needs_manual_composition') {
            flaggedCount += 1;
          } else {
            matchedCount += 1;
          }
        }

        const reportPayload: Record<string, unknown> = {
          detectedAt: new Date().toISOString(),
          ...(dRes ? { desktop: toAdaptationSummary(dRes) } : {}),
          ...(mRes ? { mobile: toAdaptationSummary(mRes) } : {}),
        };

        await svc.update(b.id, {
          ...(changed ? { desktopImage: nextDesktop, mobileImage: nextMobile } : {}),
          desktopBackupImage: nextDesktopBackup || undefined,
          mobileBackupImage: nextMobileBackup || undefined,
          adaptationReport: reportPayload,
        });
      }

      await refresh();
      toast.success(
        `Banner audit complete: ${adaptedCount} adapted (backups saved), ${matchedCount} matched, ${flaggedCount} flagged for manual composition.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to audit existing banners');
    } finally {
      setBatchAuditing(false);
      setAuditProgress(null);
    }
  };

  const move = async (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= banners.length) return;
    const ids = banners.map((b) => b.id);
    const [m] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, m);
    await getAdminBannerService().reorder(ids);
    await refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await getAdminBannerService().delete(deleteTarget.id);
      toast.success('Banner deleted');
      setDeleteTarget(null);
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete banner');
    }
  };

  const handleToggleActive = async (b: Banner) => {
    try {
      await getAdminBannerService().update(b.id, { isActive: !b.isActive });
      toast.success(b.isActive ? 'Slide deactivated' : 'Slide activated');
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update slide status');
    }
  };

  const activeCount = banners.filter((b) => b.isActive).length;
  const inactiveCount = banners.length - activeCount;
  const activeSpec = detectedSpecs?.[activePlacement];
  const modalSpec = detectedSpecs?.[placement];
  const previewContainerSpec = activeSpec?.[previewViewport];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Homepage Advertisement Carousels</h1>
          <p className="text-sm text-text-secondary">
            Manage Banner 1 (Top Hero Carousel) and Banner 2 (Mid-Page Promotional Carousel).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() => void handleAuditAndCorrectAll()}
            disabled={batchAuditing || detectingSpecs || allBanners.length === 0}
          >
            {batchAuditing ? (auditProgress || 'Auditing...') : 'Audit & Correct Existing Banners'}
          </Button>
          <Button
            variant="outline"
            leftIcon={<Eye className="h-4 w-4" />}
            onClick={() => setPreviewOpen(true)}
            disabled={banners.filter((b) => b.isActive).length === 0}
          >
            Preview Carousel
          </Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Add Slide
          </Button>
        </div>
      </div>

      {/* Placement Tabs */}
      <div className="flex gap-2 border-b border-border pb-1">
        <button
          type="button"
          onClick={() => setActivePlacement('banner_1')}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors cursor-pointer ${
            activePlacement === 'banner_1'
              ? 'border-b-2 border-primary text-primary font-bold bg-white'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          Banner 1: Hero Carousel (
          {allBanners.filter((b) => (b.placement || 'banner_1') === 'banner_1').length})
        </button>
        <button
          type="button"
          onClick={() => setActivePlacement('banner_2')}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors cursor-pointer ${
            activePlacement === 'banner_2'
              ? 'border-b-2 border-primary text-primary font-bold bg-white'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          Banner 2: Promotional Carousel (
          {allBanners.filter((b) => b.placement === 'banner_2').length})
        </button>
      </div>

      {/* Live Detected Storefront Container Specs */}
      <div className="rounded-xl bg-bg-cream/80 border border-border px-4 py-3 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-text-primary">
            <Monitor className="h-4 w-4 text-primary" />
            <span>
              Live Detected Storefront Container Dimensions (
              {activePlacement === 'banner_1' ? 'Banner 1 · .hero' : 'Banner 2 · .promo-slide'})
            </span>
          </div>
          <button
            type="button"
            onClick={() => void runLiveDetection()}
            disabled={detectingSpecs}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary hover:underline disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${detectingSpecs ? 'animate-spin' : ''}`} />
            {detectingSpecs ? 'Measuring storefront containers...' : 'Re-detect Live Containers'}
          </button>
        </div>

        {activeSpec ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg bg-white border border-border/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-text-secondary">
                <strong className="text-text-primary">Desktop ({activeSpec.desktop.breakpointLabel}):</strong>{' '}
                {Math.round(activeSpec.desktop.renderedWidth)} × {Math.round(activeSpec.desktop.renderedHeight)} px
              </span>
              <span className="font-mono font-semibold text-primary">
                Rec: {activeSpec.desktop.recommendedWidth} × {activeSpec.desktop.recommendedHeight} px (
                {activeSpec.desktop.aspectRatio.toFixed(2)}:1)
              </span>
            </div>
            <div className="rounded-lg bg-white border border-border/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-text-secondary">
                <strong className="text-text-primary">Mobile ({activeSpec.mobile.breakpointLabel}):</strong>{' '}
                {Math.round(activeSpec.mobile.renderedWidth)} × {Math.round(activeSpec.mobile.renderedHeight)} px
              </span>
              <span className="font-mono font-semibold text-primary">
                Rec: {activeSpec.mobile.recommendedWidth} × {activeSpec.mobile.recommendedHeight} px (
                {activeSpec.mobile.aspectRatio.toFixed(2)}:1)
              </span>
            </div>
          </div>
        ) : (
          <p className="text-text-secondary">Inspecting live storefront stylesheet breakpoints and container bounding boxes...</p>
        )}
      </div>

      {/* Active/Inactive Count Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white border border-border px-4 py-2.5 text-xs">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-text-primary">
            Active Slides: <span className="text-emerald-700">{activeCount}</span>
          </span>
          <span className="text-text-secondary">
            Hidden / Inactive: <span className="font-medium text-text-primary">{inactiveCount}</span>
          </span>
          <span className="text-text-secondary">Total: {banners.length}</span>
        </div>
        {activeCount === 0 && (
          <span className="text-amber-700 font-medium">
            Warning: No active slides for this placement. Storefront falls back to the approved default Yoginee creative.
          </span>
        )}
      </div>

      <div className="space-y-4">
        {banners.length === 0 ? (
          <div className="bg-white rounded-xl border border-border p-12 text-center text-text-secondary">
            <Layers className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p>No slides configured for this carousel yet.</p>
            <Button size="sm" onClick={openCreate} className="mt-3">
              Add First Slide
            </Button>
          </div>
        ) : (
          banners.map((b, idx) => {
            const dRep = b.adaptationReport?.desktop as Partial<VariantAdaptationSummary> | undefined;
            const mRep = b.adaptationReport?.mobile as Partial<VariantAdaptationSummary> | undefined;
            const hasManualFlag = Boolean(dRep?.needsManualComposition || mRep?.needsManualComposition);
            const hasBackup = Boolean(b.desktopBackupImage || b.mobileBackupImage);
            return (
            <div
              key={b.id}
              className="rounded-xl border border-border bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
            >
              <div className="flex items-start gap-4 min-w-0">
                <div className="h-24 w-36 rounded-lg bg-[#f4f1ea] text-text-primary flex items-center justify-center overflow-hidden shrink-0 text-xs text-center p-1 relative border border-border">
                  {b.mediaType === 'video' ? (
                    <div className="flex flex-col items-center gap-1 text-primary">
                      <Video className="h-6 w-6" />
                      <span className="text-[10px]">Video Slide</span>
                    </div>
                  ) : b.desktopImage ? (
                    <img src={b.desktopImage} alt={b.title || 'Banner'} className="w-full h-full object-contain" />
                  ) : (
                    <span className="opacity-80">Default Slide</span>
                  )}
                  {b.mediaType === 'video' && (
                    <span className="absolute top-1 right-1 bg-black/70 text-[9px] px-1.5 py-0.5 rounded text-white font-mono">
                      VIDEO
                    </span>
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-base text-text-primary truncate">
                      {b.title?.replace(/^\.$/, '').trim() || `Slide #${idx + 1} (Image-only clickable)`}
                    </h3>
                    <Badge variant={b.isActive ? 'success' : 'secondary'} size="sm">
                      {b.isActive ? 'Active' : 'Hidden'}
                    </Badge>
                    <Badge variant="secondary" size="sm">
                      {b.placement === 'banner_2' ? 'Banner 2 (Promo)' : 'Banner 1 (Hero)'}
                    </Badge>
                    {hasBackup && (
                      <Badge variant="success" size="sm">
                        <CheckCircle2 className="h-3 w-3 mr-1 inline" />
                        Adapted · Backup Saved
                      </Badge>
                    )}
                    {hasManualFlag && (
                      <Badge variant="warning" size="sm">
                        <AlertTriangle className="h-3 w-3 mr-1 inline" />
                        Manual Composition Needed
                      </Badge>
                    )}
                  </div>
                  {b.subheading && (
                    <p className="text-xs font-mono text-primary font-medium tracking-wide">
                      {b.subheading}
                    </p>
                  )}
                  {(b.description || b.subtitle) && (
                    <p className="text-xs sm:text-sm text-text-secondary line-clamp-2">
                      {b.description || b.subtitle}
                    </p>
                  )}
                  <div className="flex gap-4 text-xs text-primary pt-1 flex-wrap">
                    <span>
                      {b.mediaType === 'video'
                        ? 'Timing: Plays full video until completion'
                        : `Duration: ${b.durationSeconds ?? 7}s`}
                    </span>
                    <span>
                      Crop: {b.focalPoint || 'center center'}
                    </span>
                    <span>
                      {b.placement === 'banner_1' || !b.buttonText?.trim()
                        ? `Click Redirect: → ${b.buttonLink}`
                        : `Primary CTA: "${b.buttonText}" → ${b.buttonLink}`}
                    </span>
                    {b.placement === 'banner_2' && b.secondaryButtonText && (
                      <span className="text-text-secondary">
                        Secondary CTA: &ldquo;{b.secondaryButtonText}&rdquo; &rarr; {b.secondaryButtonLink}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                <Button
                  size="sm"
                  variant={b.isActive ? 'outline' : 'primary'}
                  onClick={() => void handleToggleActive(b)}
                  title={b.isActive ? 'Deactivate slide' : 'Activate slide'}
                >
                  {b.isActive ? 'Deactivate' : 'Activate'}
                </Button>
                <button
                  type="button"
                  onClick={() => void move(idx, -1)}
                  disabled={idx === 0}
                  className="p-2 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                  title="Move slide up"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void move(idx, 1)}
                  disabled={idx === banners.length - 1}
                  className="p-2 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                  title="Move slide down"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="p-2 rounded hover:bg-gray-100 text-primary cursor-pointer"
                  title="Edit slide"
                >
                  <Edit className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(b)}
                  className="p-2 rounded hover:bg-gray-100 text-rose-600 cursor-pointer"
                  title="Delete slide"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Edit / Create Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Carousel Slide' : 'Create Carousel Slide'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Carousel Placement"
              value={placement}
              onChange={(e) => setPlacement(e.target.value as BannerPlacement)}
              options={[
                { value: 'banner_1', label: 'Banner 1 (Hero Carousel)' },
                { value: 'banner_2', label: 'Banner 2 (Mid-Page Promotional Carousel)' },
              ]}
            />
            <Select
              label="Media Format"
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as BannerMediaType)}
              options={[
                { value: 'image', label: 'Still Photography (Desktop / Mobile)' },
                { value: 'video', label: 'Video (MP4 / WebM)' },
              ]}
            />
          </div>

          {placement === 'banner_1' ? (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
              <strong>Image-Only Clickable Hero Banner:</strong> Banner 1 renders only the uploaded image with no overlaid text. Clicking anywhere on the image redirects customers to the Click Redirect URL below.
            </div>
          ) : (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
              <strong>Clickable Banner 2 (Optional Overlays):</strong> The whole image is clickable and redirects to the Destination URL below. Leave the text/button boxes empty for a clean image-only banner — only boxes you fill will appear on the slide.
            </div>
          )}

          <Input
            label={
              placement === 'banner_1'
                ? 'Slide Label / Image Alt Text (for accessibility & admin reference)'
                : 'Heading (optional — leave blank for image-only banner)'
            }
            placeholder={
              placement === 'banner_1'
                ? 'e.g. Festive Offer Banner — 10% Off'
                : 'Leave empty to hide heading, or enter headline...'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          {placement === 'banner_2' && (
            <>
              <Input
                label="Eyebrow / Subheading (optional)"
                placeholder="Leave blank to hide"
                value={subheading}
                onChange={(e) => setSubheading(e.target.value)}
              />

              <Input
                label="Subtitle (optional)"
                placeholder="Leave blank to hide"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />

              <Textarea
                label="Description Body (optional)"
                placeholder="Leave blank to hide description overlay"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
              />
            </>
          )}

          {mediaType === 'video' ? (
            <div className="space-y-3 bg-muted/40 p-4 rounded-lg border border-border">
              <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                Video slides play muted in full-bleed and automatically advance only after playback finishes (<strong>ended</strong> event) rather than using the image timer.
              </div>
              <FileUpload
                label="Upload Video Advertisement (.mp4, .webm, .mov up to 30 MB)"
                accept="video/mp4,video/webm,video/quicktime"
                folder="banners"
                isVideo
                multiple={false}
                maxFiles={1}
                urls={videoUrl ? [videoUrl] : []}
                onChange={(urls) => {
                  setVideoUrl(urls[0] || '');
                  setDetectedVideoDuration(null);
                }}
                helperText="Stored directly in Laravel public/banners storage (MP4, WebM, MOV up to 30 MB)."
              />
              <Input
                label="Or Video File URL (.mp4 or .webm)"
                placeholder="https://... or /storage/banners/..."
                value={videoUrl}
                onChange={(e) => {
                  setVideoUrl(e.target.value);
                  setDetectedVideoDuration(null);
                }}
              />
              {videoUrl && (
                <div className="rounded-lg overflow-hidden border border-border bg-black/90 p-2 space-y-1">
                  <video
                    src={videoUrl}
                    controls
                    muted
                    className="w-full max-h-44 object-contain"
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setDetectedVideoDuration(d);
                    }}
                  />
                  {detectedVideoDuration !== null && (
                    <p className="text-xs text-amber-200 font-mono px-1">
                      Actual Video Duration: {detectedVideoDuration.toFixed(1)}s (will play completely before advancing)
                    </p>
                  )}
                </div>
              )}
              <FileUpload
                label="Video Poster Image"
                recommendedDimensionsLabel={
                  modalSpec
                    ? `Recommended: ${modalSpec.desktop.recommendedWidth} × ${modalSpec.desktop.recommendedHeight} px (${modalSpec.desktop.aspectRatio.toFixed(2)}:1)`
                    : 'Detecting live container dimensions...'
                }
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                folder="banners"
                target="poster"
                placement={placement}
                previewSpec={
                  modalSpec
                    ? {
                        width: modalSpec.desktop.recommendedWidth,
                        height: modalSpec.desktop.recommendedHeight,
                        renderedWidth: modalSpec.desktop.renderedWidth,
                        renderedHeight: modalSpec.desktop.renderedHeight,
                        objectFit: modalSpec.desktop.objectFit,
                        containerLabel: `Poster Frame (${formatSpecContainerLabel(modalSpec.desktop)})`,
                      }
                    : undefined
                }
                multiple={false}
                maxFiles={1}
                urls={posterImage ? [posterImage] : []}
                onChange={(urls) => setPosterImage(urls[0] || '')}
                helperText={
                  modalSpec
                    ? `Recommended ${modalSpec.desktop.recommendedWidth}×${modalSpec.desktop.recommendedHeight} px (${formatSpecContainerLabel(modalSpec.desktop)}) · PNG, JPG, JPEG, or WebP up to 10 MB`
                    : 'PNG, JPG, JPEG, or WebP up to 10 MB · Stored on Laravel server'
                }
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg bg-bg-cream border border-border px-3.5 py-2.5 text-xs text-text-secondary flex flex-wrap items-center justify-between gap-2">
                {modalSpec ? (
                  <>
                    <span>
                      <strong className="text-text-primary">Detected Desktop Target:</strong>{' '}
                      {modalSpec.desktop.recommendedWidth} × {modalSpec.desktop.recommendedHeight} px (
                      {modalSpec.desktop.aspectRatio.toFixed(2)}:1 · {modalSpec.desktop.breakpointLabel})
                    </span>
                    <span>
                      <strong className="text-text-primary">Detected Mobile Target:</strong>{' '}
                      {modalSpec.mobile.recommendedWidth} × {modalSpec.mobile.recommendedHeight} px (
                      {modalSpec.mobile.aspectRatio.toFixed(2)}:1 · {modalSpec.mobile.breakpointLabel})
                    </span>
                  </>
                ) : (
                  <span>Detecting live storefront container dimensions and responsive breakpoints...</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FileUpload
                  label="Desktop Banner Image"
                  recommendedDimensionsLabel={
                    modalSpec
                      ? `Recommended: ${modalSpec.desktop.recommendedWidth} × ${modalSpec.desktop.recommendedHeight} px`
                      : 'Detecting...'
                  }
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  folder="banners"
                  target="desktop"
                  placement={placement}
                  previewSpec={
                    modalSpec
                      ? {
                          width: modalSpec.desktop.recommendedWidth,
                          height: modalSpec.desktop.recommendedHeight,
                          renderedWidth: modalSpec.desktop.renderedWidth,
                          renderedHeight: modalSpec.desktop.renderedHeight,
                          objectFit: modalSpec.desktop.objectFit,
                          containerLabel: `Desktop Container (${modalSpec.desktop.aspectRatio.toFixed(2)}:1)`,
                        }
                      : undefined
                  }
                  backupUrl={desktopBackupImage}
                  onBackupOriginal={(orig) => setDesktopBackupImage((prev) => prev || orig)}
                  onAnalysisChange={setDesktopAnalysis}
                  multiple={false}
                  urls={desktopImages}
                  onChange={(nextUrls) => {
                    setDesktopImages(nextUrls);
                    if (nextUrls.length === 0) {
                      setDesktopBackupImage(null);
                      setDesktopAnalysis(null);
                    }
                  }}
                  maxFiles={1}
                  helperText={
                    modalSpec
                      ? `Recommended ${modalSpec.desktop.recommendedWidth}×${modalSpec.desktop.recommendedHeight} px (${formatSpecContainerLabel(modalSpec.desktop)}) · PNG, JPG, JPEG, WebP up to 10 MB`
                      : 'PNG, JPG, JPEG, WebP up to 10 MB'
                  }
                />
                <FileUpload
                  label="Mobile Banner Image"
                  recommendedDimensionsLabel={
                    modalSpec
                      ? `Recommended: ${modalSpec.mobile.recommendedWidth} × ${modalSpec.mobile.recommendedHeight} px`
                      : 'Detecting...'
                  }
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  folder="banners"
                  target="mobile"
                  placement={placement}
                  previewSpec={
                    modalSpec
                      ? {
                          width: modalSpec.mobile.recommendedWidth,
                          height: modalSpec.mobile.recommendedHeight,
                          renderedWidth: modalSpec.mobile.renderedWidth,
                          renderedHeight: modalSpec.mobile.renderedHeight,
                          objectFit: modalSpec.mobile.objectFit,
                          containerLabel: `Mobile Container (${modalSpec.mobile.aspectRatio.toFixed(2)}:1)`,
                        }
                      : undefined
                  }
                  backupUrl={mobileBackupImage}
                  onBackupOriginal={(orig) => setMobileBackupImage((prev) => prev || orig)}
                  onAnalysisChange={setMobileAnalysis}
                  multiple={false}
                  urls={mobileImages}
                  onChange={(nextUrls) => {
                    setMobileImages(nextUrls);
                    if (nextUrls.length === 0) {
                      setMobileBackupImage(null);
                      setMobileAnalysis(null);
                    }
                  }}
                  maxFiles={1}
                  helperText={
                    modalSpec
                      ? `Recommended ${modalSpec.mobile.recommendedWidth}×${modalSpec.mobile.recommendedHeight} px (${formatSpecContainerLabel(modalSpec.mobile)}) · PNG, JPG, JPEG, WebP up to 10 MB`
                      : 'PNG, JPG, JPEG, WebP up to 10 MB'
                  }
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Crop / Focal Position"
              value={focalPoint}
              onChange={(e) => setFocalPoint(e.target.value)}
              options={[
                { value: 'center center', label: 'Center (Default)' },
                { value: '65% center', label: 'Right Subject Focus' },
                { value: '35% center', label: 'Left Subject Focus' },
                { value: 'center top', label: 'Top Align' },
                { value: 'center bottom', label: 'Bottom Align' },
              ]}
            />
            <Input
              label={mediaType === 'video' ? 'Image Fallback Duration (s)' : 'Image Display Duration (s)'}
              type="number"
              min={2}
              max={120}
              value={String(durationSeconds)}
              onChange={(e) => setDurationSeconds(Math.max(2, Math.min(120, Number(e.target.value) || 7)))}
            />
            <Input
              label="Bottom Index Caption"
              placeholder="NATURE MEETS NURTURE"
              value={indexCaption}
              onChange={(e) => setIndexCaption(e.target.value)}
            />
          </div>

          <div className={placement === 'banner_1' ? 'space-y-4' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
            {placement === 'banner_2' && (
              <Input
                label="Primary Button Text (optional)"
                placeholder="Leave blank for clickable image only"
                value={buttonText}
                onChange={(e) => setButtonText(e.target.value)}
              />
            )}
            <Input
              label={
                placement === 'banner_1'
                  ? 'Click Redirect URL / Offer Link *'
                  : 'Click Redirect / Button Destination URL *'
              }
              placeholder="e.g. /product/yoginee-bhringa-hair-oil-100ml or /shop"
              value={buttonLink}
              onChange={(e) => setButtonLink(e.target.value)}
              required
            />
          </div>

          {placement === 'banner_2' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Secondary Button Text (optional)"
                placeholder="e.g. Explore Ritual"
                value={secondaryButtonText}
                onChange={(e) => setSecondaryButtonText(e.target.value)}
              />
              <Input
                label="Secondary Button Destination (optional)"
                placeholder="e.g. #philosophy or /info"
                value={secondaryButtonLink}
                onChange={(e) => setSecondaryButtonLink(e.target.value)}
              />
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="banner-is-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary cursor-pointer"
            />
            <label htmlFor="banner-is-active" className="text-sm font-medium text-text-primary cursor-pointer">
              Active on Storefront
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Slide</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Slide"
        message={`Are you sure you want to remove slide "${deleteTarget?.title}"?`}
        confirmText="Delete"
        isDanger
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {/* Live Carousel Preview Modal */}
      <Modal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={`Live Preview: ${activePlacement === 'banner_1' ? 'Banner 1 (Hero Carousel)' : 'Banner 2 (Promotional Carousel)'}`}
        size="full"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-border bg-white p-1">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  previewViewport === 'desktop'
                    ? 'bg-primary text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop{' '}
                {activeSpec
                  ? `(${activeSpec.desktop.recommendedWidth}×${activeSpec.desktop.recommendedHeight})`
                  : ''}
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  previewViewport === 'mobile'
                    ? 'bg-primary text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobile{' '}
                {activeSpec
                  ? `(${activeSpec.mobile.recommendedWidth}×${activeSpec.mobile.recommendedHeight})`
                  : ''}
              </button>
            </div>
            <span className="text-xs text-text-secondary font-mono">
              {previewContainerSpec ? formatSpecContainerLabel(previewContainerSpec) : 'Detecting container...'}
            </span>
          </div>

          <div
            className="horizons-storefront rounded-lg overflow-hidden border border-border mx-auto w-full"
            style={{
              minHeight: 'auto',
              ...(previewViewport === 'mobile' && previewContainerSpec
                ? { maxWidth: `${previewContainerSpec.viewportWidth}px` }
                : {}),
            }}
          >
            <AdvertisementSlider
              banners={banners.filter((b) => b.isActive)}
              variant={activePlacement === 'banner_1' ? 'hero' : 'promo'}
              previewMode
              previewViewport={previewViewport}
              previewContainerSpec={
                previewContainerSpec
                  ? {
                      width: previewContainerSpec.renderedWidth,
                      height: previewContainerSpec.renderedHeight,
                      viewportWidth: previewContainerSpec.viewportWidth,
                      objectFit: previewContainerSpec.objectFit,
                    }
                  : undefined
              }
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};
