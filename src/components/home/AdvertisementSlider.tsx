import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from 'lucide-react';
import type { Banner } from '../../types';

interface AdvertisementSliderProps {
  banners: Banner[];
  variant?: 'hero' | 'promo';
  defaultDurationSeconds?: number;
  previewMode?: boolean;
  previewViewport?: 'desktop' | 'mobile';
  previewContainerSpec?: {
    width: number;
    height: number;
    viewportWidth?: number;
    objectFit?: string;
  };
  loading?: boolean;
}

const DEFAULT_HERO_SLIDE: Banner = {
  id: 'default-hero',
  placement: 'banner_1',
  mediaType: 'image',
  title: 'Rooted in nature.\nMade for *you.*',
  subheading: 'THE ART OF EVERYDAY AYURVEDA',
  subtitle: "Nature's wisdom. Your ritual.",
  description:
    'Discover thoughtful Ayurvedic care for your hair,\nyour wellbeing, and the moments in between.',
  desktopImage: '/assets/banners/campaign-brand-hero-desktop.webp',
  mobileImage: '/assets/banners/campaign-brand-hero-mobile.webp',
  focalPoint: 'center center',
  indexCaption: 'NATURE MEETS NURTURE',
  buttonText: 'Discover the collection',
  buttonLink: '/shop',
  sortOrder: 1,
  durationSeconds: 7,
  isActive: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function renderFormattedText(text: string, enableEm = false): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    let content: React.ReactNode = line;
    if (enableEm) {
      if (line.includes('*')) {
        const parts = line.split(/(\*[^*]+\*)/g);
        content = parts.map((part, pIdx) =>
          part.startsWith('*') && part.endsWith('*') ? (
            <em key={pIdx}>{part.slice(1, -1)}</em>
          ) : (
            <React.Fragment key={pIdx}>{part}</React.Fragment>
          ),
        );
      } else if (/\byou\.?$/i.test(line.trim())) {
        const match = line.match(/^(.*?)(\byou\.?)$/i);
        if (match) {
          content = (
            <>
              {match[1]}
              <em>{match[2]}</em>
            </>
          );
        }
      }
    }

    return (
      <React.Fragment key={lineIdx}>
        {lineIdx > 0 && <br />}
        {content}
      </React.Fragment>
    );
  });
}

function sanitizePublicMediaUrl(url?: string | null): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:') || trimmed.startsWith('file:')) {
    console.error('[Yoginee Banner] Ignored non-persistent browser URL on public storefront:', trimmed.slice(0, 64));
    return '';
  }
  return trimmed;
}

function appendBannerVersion(url: string, updatedAt?: string): string {
  if (!url || !updatedAt || !url.includes('/storage/')) return url;
  const ts = Date.parse(updatedAt);
  if (!Number.isFinite(ts)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${ts}`;
}

function sampleHorizontalEdgeBackdrop(img: HTMLImageElement): React.CSSProperties | null {
  try {
    if (typeof window !== 'undefined' && window.innerWidth <= 700) return null;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return null;
    const sw = 48;
    const sh = 40;
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;

    const sampleBandColor = (colStart: number, colEnd: number, rowStart: number, rowEnd: number) => {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let y = rowStart; y <= rowEnd; y++) {
        for (let x = colStart; x <= colEnd; x++) {
          const idx = (y * sw + x) * 4;
          r += data[idx];
          g += data[idx + 1];
          b += data[idx + 2];
          count++;
        }
      }
      const d = Math.max(1, count);
      return `rgb(${Math.round(r / d)}, ${Math.round(g / d)}, ${Math.round(b / d)})`;
    };

    const topBand = [
      sampleBandColor(0, 1, 0, 3),
      sampleBandColor(Math.floor(sw * 0.45), Math.floor(sw * 0.55), 0, 3),
      sampleBandColor(sw - 2, sw - 1, 0, 3),
    ];
    const botBand = [
      sampleBandColor(0, 1, sh - 4, sh - 1),
      sampleBandColor(Math.floor(sw * 0.45), Math.floor(sw * 0.55), sh - 4, sh - 1),
      sampleBandColor(sw - 2, sw - 1, sh - 4, sh - 1),
    ];

    const bands: Array<[number, number, string]> = [
      [0, 5, '0%'],
      [8, 14, '28%'],
      [16, 23, '52%'],
      [25, 31, '76%'],
      [34, 39, '100%'],
    ];

    const leftStops = bands.map(([r0, r1, pct]) => `${sampleBandColor(0, 1, r0, r1)} ${pct}`).join(', ');
    const rightStops = bands.map(([r0, r1, pct]) => `${sampleBandColor(sw - 2, sw - 1, r0, r1)} ${pct}`).join(', ');

    return {
      backgroundImage: [
        `linear-gradient(180deg, ${leftStops})`,
        `linear-gradient(180deg, ${rightStops})`,
        `linear-gradient(90deg, ${topBand[0]} 0%, ${topBand[1]} 50%, ${topBand[2]} 100%)`,
        `linear-gradient(90deg, ${botBand[0]} 0%, ${botBand[1]} 50%, ${botBand[2]} 100%)`,
      ].join(', '),
      backgroundSize: '20% 100%, 20% 100%, 100% 50%, 100% 50%',
      backgroundPosition: 'left top, right top, center top, center bottom',
      backgroundRepeat: 'no-repeat',
    };
  } catch {
    return null;
  }
}

export const AdvertisementSlider: React.FC<AdvertisementSliderProps> = ({
  banners,
  variant = 'hero',
  defaultDurationSeconds = 7,
  previewMode = false,
  previewViewport,
  previewContainerSpec,
  loading = false,
}) => {
  const slides = useMemo(() => (banners.length > 0 ? banners : [DEFAULT_HERO_SLIDE]), [banners]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [videoErrors, setVideoErrors] = useState<Record<string, boolean>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [slideEdgeBgs, setSlideEdgeBgs] = useState<Record<string, React.CSSProperties>>({});

  const captureEdgeBackdrop = useCallback((key: string, img: HTMLImageElement) => {
    const styleObj = sampleHorizontalEdgeBackdrop(img);
    if (!styleObj) return;
    setSlideEdgeBgs((prev) =>
      prev[key]?.backgroundImage === styleObj.backgroundImage ? prev : { ...prev, [key]: styleObj },
    );
  }, []);

  const videoRefs = useRef<Map<number, HTMLVideoElement>>(new Map());
  const timerRef = useRef<number | null>(null);
  const prevIndexRef = useRef<number>(-1);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  // Clamp current index if banners list shrinks
  useEffect(() => {
    if (currentIndex >= slides.length) {
      setCurrentIndex(0);
    }
  }, [slides.length, currentIndex]);

  const nextSlide = useCallback(() => {
    setAutoplayBlocked(false);
    setIsVideoPaused(false);
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setAutoplayBlocked(false);
    setIsVideoPaused(false);
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const goToSlide = useCallback((idx: number) => {
    setAutoplayBlocked(false);
    setIsVideoPaused(false);
    setCurrentIndex(idx);
  }, []);

  const getSlideKey = (slide: Banner, idx: number) => `${slide.id || idx}`;

  // Mixed-media slide-specific lifecycle manager (Images use durationSeconds; Videos wait for `ended`)
  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const slideChanged = prevIndexRef.current !== currentIndex;
    prevIndexRef.current = currentIndex;

    // Pause all inactive videos cleanly
    videoRefs.current.forEach((videoEl, idx) => {
      if (idx !== currentIndex && videoEl && !videoEl.paused) {
        videoEl.pause();
      }
    });

    const activeSlide = slides[currentIndex];
    if (!activeSlide) return;

    const slideKey = getSlideKey(activeSlide, currentIndex);
    const isVideoSlide =
      activeSlide.mediaType === 'video' &&
      Boolean(activeSlide.videoUrl) &&
      !videoErrors[slideKey];

    if (isVideoSlide) {
      const vid = videoRefs.current.get(currentIndex);
      if (vid) {
        if (slideChanged) {
          vid.currentTime = 0;
        }
        if (!isPaused && !isVideoPaused) {
          const playPromise = vid.play();
          if (playPromise !== undefined) {
            playPromise
              .then(() => {
                setAutoplayBlocked(false);
              })
              .catch(() => {
                setAutoplayBlocked(true);
              });
          }
        } else {
          vid.pause();
        }
      }
      // Video slides NEVER use a fixed timeout timer — they advance strictly on `ended`
      return;
    }

    // Image slide lifecycle (always active on startup unless manually paused)
    if (slides.length <= 1 || isPaused) return;

    const durationSec = Math.max(2, activeSlide.durationSeconds ?? defaultDurationSeconds);
    timerRef.current = window.setTimeout(() => {
      nextSlide();
    }, durationSec * 1000);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [currentIndex, slides, isPaused, isVideoPaused, videoErrors, defaultDurationSeconds, nextSlide]);

  const handleVideoEnded = (idx: number) => {
    if (idx !== currentIndex) return;
    if (slides.length > 1) {
      nextSlide();
    } else {
      // Single hero video: reset cleanly and keep on end frame or allow replay
      setIsVideoPaused(true);
    }
  };

  const handleVideoError = (key: string, failedUrl?: string) => {
    console.error('[Yoginee Banner] Failed to load video media URL:', failedUrl || '(empty)');
    setVideoErrors((prev) => ({ ...prev, [key]: true }));
  };

  const handleImageError = (key: string, failedUrl?: string) => {
    if (imageErrors[key]) return;
    console.error('[Yoginee Banner] Failed to load image media URL:', failedUrl || '(empty)');
    setImageErrors((prev) => ({ ...prev, [key]: true }));
  };

  const handleManualPlay = () => {
    const vid = videoRefs.current.get(currentIndex);
    if (!vid) return;
    setIsVideoPaused(false);
    setAutoplayBlocked(false);
    void vid.play().catch(() => setAutoplayBlocked(true));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      nextSlide();
    } else if (e.key === 'ArrowLeft') {
      prevSlide();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchEndX.current = null;
    setIsPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const diff = touchStartX.current - touchEndX.current;
      if (Math.abs(diff) > 45) {
        if (diff > 0) nextSlide();
        else prevSlide();
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (loading && banners.length === 0) {
    return variant === 'promo' ? null : (
      <section className="hero" aria-label="Featured banner loading">
        <div
          className="hero-media-frame animate-pulse"
          style={{ minHeight: '280px', backgroundColor: '#efeae0' }}
          aria-hidden="true"
        />
      </section>
    );
  }

  // ── Banner 2: Mid-Page Promotional Carousel ──────────────────────────
  if (variant === 'promo') {
    return (
      <section
        className="promo-slider-section promo-slider"
        id="promotions"
        aria-roledescription="carousel"
        aria-label="Promotional highlights"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onKeyDown={handleKeyDown}
        tabIndex={0}
      >
        <div className="slider-container">
          <div
            className="slider-track"
            style={{ transform: `translateX(-${currentIndex * 100}%)` }}
          >
            {slides.map((slide, idx) => {
              const key = getSlideKey(slide, idx);
              const safeVideo = sanitizePublicMediaUrl(slide.videoUrl);
              const hasVideo = slide.mediaType === 'video' && Boolean(safeVideo) && !videoErrors[key];
              const focal = slide.focalPoint && slide.focalPoint !== 'center center' ? slide.focalPoint : undefined;
              const fallbackImg = '/assets/products/yoginee-bhringa-hair-oil-botanical.webp';
              const safeDesktop = appendBannerVersion(
                sanitizePublicMediaUrl(slide.desktopImageUrl ?? slide.desktopImage) || fallbackImg,
                slide.updatedAt,
              );
              const safeMobile = appendBannerVersion(
                sanitizePublicMediaUrl(slide.mobileImageUrl ?? slide.mobileImage) || safeDesktop,
                slide.updatedAt,
              );
              const imgError = Boolean(imageErrors[`promo-${key}`]);

              const targetLink = (slide.buttonLink || '/shop').trim() || '/shop';
              const isExternalLink = /^https?:\/\//i.test(targetLink);
              const promoSubheading = (slide.subheading ?? '').trim();
              const rawPromoTitle = (slide.title ?? '').trim();
              const promoTitle = rawPromoTitle === '.' ? '' : rawPromoTitle;
              const promoBody = (slide.description || slide.subtitle || '').trim();
              const promoPrimaryBtn = (slide.buttonText ?? '').trim();
              const promoSecondaryBtn = (slide.secondaryButtonText ?? '').trim();
              const hasPromoTextBoxes = Boolean(
                promoSubheading || promoTitle || promoBody || promoPrimaryBtn || promoSecondaryBtn,
              );
              const accessiblePromoLabel =
                promoTitle.replace(/\*/g, '').replace(/\n/g, ' ').trim() ||
                promoPrimaryBtn ||
                'Explore Yoginee promotional offer';

              const promoMedia = hasVideo ? (
                <video
                  ref={(el) => {
                    if (el) videoRefs.current.set(idx, el);
                    else videoRefs.current.delete(idx);
                  }}
                  src={safeVideo}
                  poster={sanitizePublicMediaUrl(slide.posterImage) || safeDesktop}
                  muted
                  playsInline
                  onEnded={() => handleVideoEnded(idx)}
                  onError={() => handleVideoError(key, safeVideo)}
                  style={focal ? { objectPosition: focal } : undefined}
                />
              ) : previewViewport === 'mobile' ? (
                <img
                  src={imgError ? fallbackImg : safeMobile}
                  alt={accessiblePromoLabel}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  onError={() => handleImageError(`promo-${key}`, safeMobile)}
                  style={{
                    objectFit: (previewContainerSpec?.objectFit as React.CSSProperties['objectFit']) || 'contain',
                    objectPosition: 'center center',
                    backgroundColor: '#eae5dc',
                  }}
                />
              ) : (
                <picture>
                  {previewViewport !== 'desktop' && (
                    <source
                      media="(max-width: 700px)"
                      srcSet={imgError ? fallbackImg : safeMobile}
                    />
                  )}
                  <img
                    src={imgError ? fallbackImg : safeDesktop}
                    alt={accessiblePromoLabel}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    onLoad={(e) => captureEdgeBackdrop(`promo-${key}`, e.currentTarget)}
                    onError={() => handleImageError(`promo-${key}`, safeDesktop)}
                    style={{ objectFit: 'contain', objectPosition: 'center center' }}
                  />
                </picture>
              );

              return (
                <div
                  key={key}
                  className="slider-slide"
                  aria-hidden={currentIndex !== idx}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} of ${slides.length}`}
                >
                  <div
                    className="promo-slide"
                    style={slideEdgeBgs[`promo-${key}`]}
                  >
                    {isExternalLink ? (
                      <a
                        className="promo-media-link"
                        href={targetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={accessiblePromoLabel}
                        tabIndex={currentIndex === idx ? 0 : -1}
                      >
                        {promoMedia}
                      </a>
                    ) : (
                      <Link
                        className="promo-media-link"
                        to={targetLink}
                        aria-label={accessiblePromoLabel}
                        tabIndex={currentIndex === idx ? 0 : -1}
                      >
                        {promoMedia}
                      </Link>
                    )}
                    {hasPromoTextBoxes && (
                      <>
                        <div className="promo-slide-shade" />
                        <div className="promo-slide-content">
                          {promoSubheading && <span className="eyebrow">{promoSubheading}</span>}
                          {promoTitle && <h2>{renderFormattedText(promoTitle, true)}</h2>}
                          {promoBody && <p>{promoBody}</p>}
                          {(promoPrimaryBtn || promoSecondaryBtn) && (
                            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                              {promoPrimaryBtn && (
                                <Link className="primary-button" to={targetLink}>
                                  {promoPrimaryBtn} <ArrowUpRight size={18} />
                                </Link>
                              )}
                              {promoSecondaryBtn && (
                                <Link className="secondary-button" to={slide.secondaryButtonLink || '/info'}>
                                  {promoSecondaryBtn}
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {slides.length > 1 && (
            <>
              <button
                type="button"
                className="slider-nav-btn slider-nav-prev"
                onClick={prevSlide}
                aria-label="Previous promotional slide"
              >
                <ArrowLeft size={18} />
              </button>
              <button
                type="button"
                className="slider-nav-btn slider-nav-next"
                onClick={nextSlide}
                aria-label="Next promotional slide"
              >
                <ArrowRight size={18} />
              </button>

              <div className="slider-dots" role="tablist" aria-label="Slide indicators">
                {slides.map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    className={`slider-dot ${currentIndex === dotIdx ? 'active' : ''}`}
                    onClick={() => goToSlide(dotIdx)}
                    role="tab"
                    aria-selected={currentIndex === dotIdx}
                    aria-label={`Go to slide ${dotIdx + 1}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  // ── Banner 1: Full-Bleed Hostinger Horizons Hero Carousel ─────────────
  const activeSlide = slides[currentIndex] || DEFAULT_HERO_SLIDE;
  const activeKey = getSlideKey(activeSlide, currentIndex);
  const activeIsVideo =
    activeSlide.mediaType === 'video' &&
    Boolean(activeSlide.videoUrl) &&
    !videoErrors[activeKey];

  const handleTogglePause = () => {
    if (activeIsVideo) {
      const vid = videoRefs.current.get(currentIndex);
      if (vid) {
        if (vid.paused) {
          setIsVideoPaused(false);
          setIsPaused(false);
          setAutoplayBlocked(false);
          void vid.play().catch(() => setAutoplayBlocked(true));
        } else {
          setIsVideoPaused(true);
          vid.pause();
        }
        return;
      }
    }
    setIsPaused((prev) => !prev);
  };

  return (
    <div
      className="hero-frame"
      style={
        previewViewport === 'mobile' && previewContainerSpec?.viewportWidth
          ? { maxWidth: `${previewContainerSpec.viewportWidth}px`, margin: '0 auto', padding: 0 }
          : undefined
      }
    >
      <section
        className="hero hero-slider"
        style={
          previewMode && previewContainerSpec?.width && previewContainerSpec?.height
            ? {
                aspectRatio: `${previewContainerSpec.width} / ${previewContainerSpec.height}`,
                height: 'auto',
                minHeight: 0,
                ...(previewViewport === 'mobile'
                  ? { borderRadius: 0, backgroundColor: '#eae5dc' }
                  : {}),
              }
            : undefined
        }
        aria-roledescription="carousel"
        aria-label="Featured Yoginee Rituals"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onKeyDown={handleKeyDown}
        tabIndex={0}
      >
      <div className="hero-slides-stack">
        {slides.map((slide, idx) => {
          const key = getSlideKey(slide, idx);
          const isCurrent = idx === currentIndex;
          const safeVideo = sanitizePublicMediaUrl(slide.videoUrl);
          const isVideo = slide.mediaType === 'video' && Boolean(safeVideo) && !videoErrors[key];
          const customFocal =
            slide.focalPoint && slide.focalPoint !== 'center center' ? slide.focalPoint : undefined;
          const fallbackDesktop = '/assets/banners/campaign-brand-hero-desktop.webp';
          const fallbackMobile = '/assets/banners/campaign-brand-hero-desktop.webp';
          const safeDesktop = appendBannerVersion(
            sanitizePublicMediaUrl(slide.desktopImageUrl ?? slide.desktopImage) || fallbackDesktop,
            slide.updatedAt,
          );
          const rawSafeMobile = sanitizePublicMediaUrl(slide.mobileImageUrl ?? slide.mobileImage);
          const isBuiltInPortraitMobile =
            rawSafeMobile.startsWith('/assets/banners/campaign-') && rawSafeMobile.endsWith('-mobile.webp');
          const safeMobile = isBuiltInPortraitMobile
            ? safeDesktop
            : appendBannerVersion(rawSafeMobile || safeDesktop || fallbackMobile, slide.updatedAt);
          const heroImgError = Boolean(imageErrors[`hero-${key}`]);
          const targetLink = (slide.buttonLink || '/shop').trim() || '/shop';
          const isExternalLink = /^https?:\/\//i.test(targetLink);
          const accessibleLabel = slide.title?.replace(/\*/g, '').replace(/\n/g, ' ').trim() || 'Explore Yoginee Healthcare offer';

          const mediaElement = isVideo ? (
            <video
              ref={(el) => {
                if (el) videoRefs.current.set(idx, el);
                else videoRefs.current.delete(idx);
              }}
              src={safeVideo}
              poster={sanitizePublicMediaUrl(slide.posterImage) || safeDesktop}
              muted
              playsInline
              preload={idx === 0 || isCurrent ? 'auto' : 'metadata'}
              onEnded={() => handleVideoEnded(idx)}
              onError={() => handleVideoError(key, safeVideo)}
              style={customFocal ? { objectPosition: customFocal } : undefined}
            />
          ) : previewViewport === 'mobile' ? (
            <img
              src={heroImgError ? fallbackMobile : safeMobile}
              alt={accessibleLabel}
              fetchPriority={idx === 0 ? 'high' : 'auto'}
              loading={idx === 0 ? 'eager' : 'lazy'}
              onError={() => handleImageError(`hero-${key}`, safeMobile)}
              style={{
                objectFit: (previewContainerSpec?.objectFit as React.CSSProperties['objectFit']) || 'contain',
                objectPosition: 'center center',
              }}
            />
          ) : (
            <picture>
              {previewViewport !== 'desktop' && (
                <source
                  media="(max-width: 700px)"
                  srcSet={heroImgError ? fallbackMobile : safeMobile}
                />
              )}
              <img
                src={heroImgError ? fallbackDesktop : safeDesktop}
                alt={accessibleLabel}
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                loading={idx === 0 ? 'eager' : 'lazy'}
                onLoad={(e) => captureEdgeBackdrop(`hero-${key}`, e.currentTarget)}
                onError={() => handleImageError(`hero-${key}`, safeDesktop)}
                style={{ objectFit: 'contain', objectPosition: 'center center' }}
              />
            </picture>
          );

          return (
            <div
              key={key}
              className={`hero-slide ${isCurrent ? 'is-active' : ''}`}
              style={slideEdgeBgs[`hero-${key}`]}
              aria-hidden={!isCurrent}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} of ${slides.length}`}
            >
              {isExternalLink ? (
                <a
                  className="hero-media-link"
                  href={targetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={accessibleLabel}
                  tabIndex={isCurrent ? 0 : -1}
                >
                  {mediaElement}
                </a>
              ) : (
                <Link
                  className="hero-media-link"
                  to={targetLink}
                  aria-label={accessibleLabel}
                  tabIndex={isCurrent ? 0 : -1}
                >
                  {mediaElement}
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {/* Autoplay-blocked or manually paused video playback prompt */}
      {activeIsVideo && (autoplayBlocked || isVideoPaused) && (
        <button
          type="button"
          className="hero-video-play-btn"
          onClick={handleManualPlay}
          aria-label="Play hero video"
        >
          <Play size={16} fill="currentColor" /> Play Video
        </button>
      )}
      </section>

      {/* Compact slider controls positioned cleanly below the banner image */}
      {slides.length > 1 && (
        <div
          className="hero-controls-bar"
          role="region"
          aria-label="Hero slide controls"
        >
          <button
            type="button"
            className="hero-ctrl-btn"
            onClick={prevSlide}
            aria-label="Previous hero slide"
          >
            <ChevronLeft size={14} />
          </button>

          <div className="hero-controls-dots" role="tablist" aria-label="Hero slide indicators">
            {slides.map((_, dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                className={`slider-dot ${currentIndex === dotIdx ? 'active' : ''}`}
                onClick={() => goToSlide(dotIdx)}
                role="tab"
                aria-selected={currentIndex === dotIdx}
                aria-label={`Go to hero slide ${dotIdx + 1}`}
              />
            ))}
          </div>

          <button
            type="button"
            className="hero-ctrl-btn"
            onClick={nextSlide}
            aria-label="Next hero slide"
          >
            <ChevronRight size={14} />
          </button>

          <button
            type="button"
            className="hero-ctrl-btn"
            onClick={handleTogglePause}
            aria-label={isPaused || isVideoPaused ? 'Resume slideshow' : 'Pause slideshow'}
            title={isPaused || isVideoPaused ? 'Resume slideshow' : 'Pause slideshow'}
          >
            {isPaused || isVideoPaused ? <Play size={12} /> : <Pause size={12} />}
          </button>
        </div>
      )}
    </div>
  );
};
