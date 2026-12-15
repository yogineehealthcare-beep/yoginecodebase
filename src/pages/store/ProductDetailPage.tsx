import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Film,
  Heart,
  MapPin,
  Minus,
  Pause,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ProductGrid, ProductVisual } from '../../components/product';
import { CustomerReviewsSection } from '../../components/home';
import { useProduct, usePublicSettings, useRelatedProducts } from '../../hooks';
import { getShippingService } from '../../services';
import { useAuthStore, useCartStore, useWishlistStore } from '../../stores';
import type { ShippingQuote } from '../../types';
import {
  calcDiscountPercent,
  formatPrice,
  resolveProductMediaItems,
} from '../../utils';
import {
  buildBreadcrumbNode,
  buildOrganizationAndBrandNodes,
  buildProductNode,
  OFFICIAL_SITE_ORIGIN,
  OFFICIAL_SITE_URL,
  toAbsoluteSiteUrl,
  usePageSeo,
} from '../../utils/seo';

const badgeLabel: Record<string, string> = {
  bestseller: 'Best Seller',
  new: 'New Launch',
  sale: 'Special Offer',
  limited: 'Limited Edition',
};

/**
 * Yoginee Healthcare Product Detail Page
 * Two-column desktop layout (gallery left, structured product info right),
 * interactive gallery thumbnails, single-line desktop title, real coupon & delivery boxes,
 * quantity stepper, side-by-side ADD TO CART / BUY NOW actions, and inline See More / See Less.
 */
export const ProductDetailPage: React.FC = () => {
  const { slug = '' } = useParams();
  const navigate = useNavigate();

  const { data: product, isLoading } = useProduct(slug);
  const { data: related = [] } = useRelatedProducts(product?.id ?? '');
  const { data: settings } = usePublicSettings();

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const addItem = useCartStore((s) => s.addItem);
  const { isInWishlist, toggleItem } = useWishlistStore();

  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState(false);
  const [added, setAdded] = useState(false);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : true,
  );
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [videoAutoplayBlocked, setVideoAutoplayBlocked] = useState(false);
  const [videoErrors, setVideoErrors] = useState<Record<string, boolean>>({});
  const [descExpanded, setDescExpanded] = useState(false);

  const [pincode, setPincode] = useState('');
  const [checkedPincode, setCheckedPincode] = useState<string | null>(null);
  const [pinQuote, setPinQuote] = useState<ShippingQuote | null>(null);
  const [pinChecking, setPinChecking] = useState(false);
  const [pincodeError, setPincodeError] = useState<string | null>(null);

  const swipeStartX = useRef<number | null>(null);
  const swipeEndX = useRef<number | null>(null);
  const buyLockRef = useRef(false);
  const galleryVideoRef = useRef<HTMLVideoElement | null>(null);

  const galleryMedia = useMemo(() => resolveProductMediaItems(product, true), [product]);

  useEffect(() => {
    if (product) {
      const def = product.variants.find((v) => v.isDefault) ?? product.variants[0];
      setSelectedVariantId(def?.id);
      setQuantity(1);
      setAdded(false);
      setSelectedImageIdx(0);
      setVideoErrors({});
      setVideoAutoplayBlocked(false);
      setDescExpanded(false);
      if (typeof window !== 'undefined' && window.matchMedia) {
        setIsSlideshowPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
    }
  }, [product]);

  const activeVariant =
    product?.variants.find((v) => v.id === selectedVariantId) ?? product?.variants[0];
  const pricePaise = activeVariant ? activeVariant.pricePaise : (product?.pricePaise ?? 0);
  const mrpPaise = activeVariant ? activeVariant.mrpPaise : (product?.mrpPaise ?? 0);
  const discountPercent = calcDiscountPercent(mrpPaise, pricePaise);
  const showDiscount = mrpPaise > pricePaise && discountPercent > 0;
  const stock = activeVariant ? activeVariant.stock : (product?.stock ?? 0);
  const wishlisted = product ? isInWishlist(product.id) : false;
  const safeIdx = galleryMedia.length > 0 ? selectedImageIdx % galleryMedia.length : 0;
  const activeMedia = galleryMedia[safeIdx];
  const activeIsVideo = Boolean(activeMedia && activeMedia.type === 'video' && !videoErrors[activeMedia.id]);
  const ribbon = product?.badge ? badgeLabel[product.badge] || '' : '';

  // Image slideshow: default 2s per image; paused during active video or customer interaction
  useEffect(() => {
    if (!isSlideshowPlaying || galleryMedia.length <= 1 || activeIsVideo || !activeMedia) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSelectedImageIdx((prev) => (prev + 1) % galleryMedia.length);
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [isSlideshowPlaying, galleryMedia.length, activeIsVideo, activeMedia, safeIdx]);

  // Video slide lifecycle: autoplay muted, advance only onEnded (no 2s image timer)
  useEffect(() => {
    const vid = galleryVideoRef.current;
    if (!vid || !activeIsVideo) return;

    vid.muted = isVideoMuted;
    setVideoAutoplayBlocked(false);

    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => setVideoAutoplayBlocked(true));
    }

    return () => {
      vid.pause();
    };
  }, [activeIsVideo, activeMedia?.id, isVideoMuted]);

  const handleManualMediaSelect = (nextIdx: number) => {
    if (galleryMedia.length === 0) return;
    const bounded = ((nextIdx % galleryMedia.length) + galleryMedia.length) % galleryMedia.length;
    setSelectedImageIdx(bounded);
    setIsSlideshowPlaying(false);
    setVideoAutoplayBlocked(false);
  };

  const reviewCount = product?.reviewCount ?? 0;
  const averageRating = product?.averageRating ?? 0;
  const productCanonicalUrl = `${OFFICIAL_SITE_ORIGIN}/product/${product?.slug || slug}`;

  usePageSeo({
    title: product
      ? `${product.name} | Yoginee Healthcare`
      : 'Yoginee Healthcare Product',
    description:
      product?.shortDescription?.trim() ||
      product?.description?.trim() ||
      'Authentic Ayurvedic formulation from Yoginee Healthcare.',
    canonicalUrl: productCanonicalUrl,
    ogType: 'product',
    ogImage: toAbsoluteSiteUrl(product?.images?.[0] || product?.desktopCardImage),
    productMeta: product
      ? {
          priceAmount: (Math.max(0, pricePaise) / 100).toFixed(2),
          priceCurrency: 'INR',
        }
      : undefined,
    structuredDataGraph: product
      ? [
          ...buildOrganizationAndBrandNodes(settings),
          buildBreadcrumbNode([
            { name: 'Home', itemUrl: OFFICIAL_SITE_URL },
            { name: 'All Products', itemUrl: `${OFFICIAL_SITE_ORIGIN}/shop` },
            { name: product.name, itemUrl: productCanonicalUrl },
          ]),
          buildProductNode(product, {
            canonicalUrl: productCanonicalUrl,
            pricePaise,
            sku: activeVariant?.sku || product.sku,
            stock,
          }),
        ]
      : buildOrganizationAndBrandNodes(settings),
  });

  const lineSubtotalPaise = pricePaise * quantity;

  if (isLoading) {
    return (
      <main className="page-shell">
        <p>Loading ritual…</p>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="page-shell empty-state">
        <h1>Product not found.</h1>
        <p>This product is no longer available.</p>
        <Link className="primary-button" to="/shop">
          Back to the collection
        </Link>
      </main>
    );
  }

  const handleAdd = async () => {
    if (stock <= 0 || adding || buying) return;
    setAdding(true);
    setAdded(true);
    try {
      await addItem(product.id, activeVariant?.id, quantity, {
        pricePaise,
        mrpPaise,
      });
      toast.success(`Added ${product.name} to cart`);
    } catch (err) {
      setAdded(false);
      toast.error(err instanceof Error ? err.message : 'Unable to add to cart');
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = () => {
    if (stock <= 0 || buying || adding || buyLockRef.current) return;
    buyLockRef.current = true;
    setBuying(true);
    const checkoutTarget = `/checkout?mode=buy_now&productId=${encodeURIComponent(product.id)}&variantId=${encodeURIComponent(activeVariant?.id ?? '')}&qty=${quantity}`;
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(checkoutTarget)}`);
    } else {
      navigate(checkoutTarget);
    }
  };

  const handleWishlist = async () => {
    const saved = await toggleItem(product.id);
    toast.success(saved ? 'Saved to wishlist' : 'Removed from wishlist');
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: product.name,
          text: product.shortDescription || product.name,
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Product link copied');
      } else {
        toast.success('Share link ready in address bar');
      }
    } catch {
      // User cancelled native share sheet silently
    }
  };

  const handleGalleryTouchStart = (e: React.TouchEvent) => {
    swipeStartX.current = e.touches[0]?.clientX ?? null;
    swipeEndX.current = null;
  };

  const handleGalleryTouchMove = (e: React.TouchEvent) => {
    swipeEndX.current = e.touches[0]?.clientX ?? null;
  };

  const handleGalleryTouchEnd = () => {
    if (!product || galleryMedia.length <= 1) return;
    if (swipeStartX.current !== null && swipeEndX.current !== null) {
      const diff = swipeStartX.current - swipeEndX.current;
      if (Math.abs(diff) > 36) {
        handleManualMediaSelect(diff > 0 ? safeIdx + 1 : safeIdx - 1);
      }
    }
    swipeStartX.current = null;
    swipeEndX.current = null;
  };

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setCheckedPincode(null);
      setPinQuote(null);
      setPincodeError('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    setPincodeError(null);
    setCheckedPincode(cleaned);
    setPinChecking(true);
    try {
      const q = await getShippingService().getQuote({
        pinCode: cleaned,
        subtotalPaise: lineSubtotalPaise,
      });
      setPinQuote(q);
    } catch {
      setPinQuote(null);
      setPincodeError('Unable to fetch DTDC shipping quote right now.');
    } finally {
      setPinChecking(false);
    }
  };

  const codAvailable = settings?.codAvailable ?? true;

  const hasLongContent = Boolean(
    product.ingredients ||
      product.usage ||
      product.additionalDetails ||
      product.safetyInfo ||
      product.description.length > 160,
  );

  return (
    <>
      <main className="page-shell pdp-page-shell">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden="true"> / </span>
          <Link to="/shop">All Products</Link>
          <span aria-hidden="true"> / </span>
          <span>{product.name}</span>
        </nav>

        <section className="detail-grid pdp-layout">
          {/* ── LEFT COLUMN: PRODUCT GALLERY ──────────────────────── */}
          <div className="pdp-gallery">
            <div
              className="pdp-main-stage"
              onTouchStart={handleGalleryTouchStart}
              onTouchMove={handleGalleryTouchMove}
              onTouchEnd={handleGalleryTouchEnd}
            >
              {ribbon && <span className="pdp-badge-pill">{ribbon}</span>}
              <div className="pdp-stage-actions">
                <button
                  type="button"
                  className="pdp-stage-icon-btn"
                  aria-pressed={wishlisted}
                  aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                  onClick={() => void handleWishlist()}
                >
                  <Heart size={18} fill={wishlisted ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  className="pdp-stage-icon-btn"
                  aria-label={`Share ${product.name}`}
                  onClick={() => void handleShare()}
                >
                  <Share2 size={17} />
                </button>
              </div>

              {activeMedia ? (
                activeMedia.type === 'video' ? (
                  videoErrors[activeMedia.id] ? (
                    <div className="pdp-video-fallback" role="status">
                      <Film size={28} />
                      <p>Video could not be played cleanly on this device.</p>
                      {galleryMedia.length > 1 && (
                        <button
                          type="button"
                          className="pdp-fallback-next-btn"
                          onClick={() => handleManualMediaSelect(safeIdx + 1)}
                        >
                          View next product media &rarr;
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="pdp-video-stage-wrap">
                      <video
                        key={activeMedia.id}
                        ref={galleryVideoRef}
                        className="detail-image pdp-main-image"
                        src={activeMedia.url}
                        muted={isVideoMuted}
                        playsInline
                        preload="auto"
                        onEnded={() => {
                          if (galleryMedia.length > 1 && isSlideshowPlaying) {
                            setSelectedImageIdx((prev) => (prev + 1) % galleryMedia.length);
                          }
                        }}
                        onError={() =>
                          setVideoErrors((prev) => ({ ...prev, [activeMedia.id]: true }))
                        }
                      />
                      <button
                        type="button"
                        className="pdp-video-sound-btn"
                        aria-label={isVideoMuted ? 'Unmute product video' : 'Mute product video'}
                        onClick={() => {
                          const nextMuted = !isVideoMuted;
                          setIsVideoMuted(nextMuted);
                          if (galleryVideoRef.current) {
                            galleryVideoRef.current.muted = nextMuted;
                          }
                        }}
                      >
                        {isVideoMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                      </button>
                      {videoAutoplayBlocked && (
                        <button
                          type="button"
                          className="pdp-video-play-prompt"
                          onClick={() => {
                            setVideoAutoplayBlocked(false);
                            void galleryVideoRef.current?.play().catch(() => {
                              setVideoErrors((prev) => ({ ...prev, [activeMedia.id]: true }));
                            });
                          }}
                        >
                          <Play size={15} fill="currentColor" /> Play Video
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <img
                    className="detail-image pdp-main-image"
                    src={activeMedia.url}
                    alt={`${product.name} view ${safeIdx + 1}`}
                    width={700}
                    height={700}
                  />
                )
              ) : (
                <div className="detail-image pdp-main-image">
                  <ProductVisual
                    name={product.name}
                    categoryId={product.categoryId}
                    variantLabel={activeVariant?.name?.trim() || undefined}
                  />
                </div>
              )}
            </div>

            {galleryMedia.length > 1 && (
              <div className="pdp-gallery-controls-row">
                <div className="pdp-stage-dots" role="tablist" aria-label="Product gallery items">
                  {galleryMedia.map((item, dotIdx) => (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={safeIdx === dotIdx}
                      aria-label={`View gallery ${item.type} ${dotIdx + 1}`}
                      className={`pdp-stage-dot ${safeIdx === dotIdx ? 'is-active' : ''}`}
                      onClick={() => handleManualMediaSelect(dotIdx)}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  className="pdp-slideshow-toggle-btn"
                  aria-label={isSlideshowPlaying ? 'Pause gallery slideshow' : 'Play gallery slideshow'}
                  title={isSlideshowPlaying ? 'Pause slideshow' : 'Play slideshow'}
                  onClick={() => setIsSlideshowPlaying((prev) => !prev)}
                >
                  {isSlideshowPlaying ? <Pause size={12} /> : <Play size={12} />}
                </button>
              </div>
            )}

            {galleryMedia.length > 0 && (
              <div className="pdp-thumbs-bar">
                {galleryMedia.length > 1 && (
                  <button
                    type="button"
                    className="pdp-thumb-arrow"
                    aria-label="Previous product media"
                    onClick={() => handleManualMediaSelect(safeIdx - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                )}

                <div className="thumbnails pdp-thumbnails" role="list" aria-label="Product gallery thumbnails">
                  {galleryMedia.map((media, idx) => (
                    <button
                      key={media.id}
                      type="button"
                      className={`pdp-thumb-btn ${safeIdx === idx ? 'is-selected' : ''}`}
                      aria-pressed={safeIdx === idx}
                      aria-label={`View ${media.type} ${idx + 1} of ${product.name}`}
                      onClick={() => handleManualMediaSelect(idx)}
                    >
                      {media.type === 'video' ? (
                        <div className="pdp-thumb-video">
                          <video src={media.url} muted playsInline preload="metadata" />
                          <span className="pdp-thumb-video-icon" aria-hidden="true">
                            <Play size={12} fill="currentColor" />
                          </span>
                        </div>
                      ) : (
                        <img src={media.url} alt={`${product.name} thumbnail ${idx + 1}`} width={76} height={76} />
                      )}
                    </button>
                  ))}
                </div>

                {galleryMedia.length > 1 && (
                  <button
                    type="button"
                    className="pdp-thumb-arrow"
                    aria-label="Next product media"
                    onClick={() => handleManualMediaSelect(safeIdx + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* ── RIGHT COLUMN: PRODUCT INFORMATION (1 → 11) ────────── */}
          <div className="detail-copy pdp-info">
            {/* 1. Single-line product title + 3. Star rating badge */}
            <div className="pdp-title-rating-row">
              <h1 className="pdp-title" title={product.name}>
                {product.name}
              </h1>

              {reviewCount > 0 && (
                <a href="#reviews" className="pdp-rating-badge" aria-label={`Rated ${averageRating.toFixed(1)} out of 5 across ${reviewCount} reviews`}>
                  <Star size={14} fill="currentColor" className="pdp-rating-star" />
                  <strong>{averageRating.toFixed(1)}</strong>
                  <span>· {reviewCount} {reviewCount === 1 ? 'Review' : 'Reviews'}</span>
                </a>
              )}
            </div>

            {/* 2. Product variant / size / SKU metadata */}
            <p className="pdp-variant-subtitle">
              {activeVariant?.name?.trim() ? `${activeVariant.name.trim()} · ` : ''}
              {activeVariant?.sku || product.sku ? `SKU ${activeVariant?.sku || product.sku} · ` : ''}
              <span className={stock > 0 ? 'pdp-stock-in' : 'pdp-stock-out'}>
                {stock > 0 ? (stock <= 5 ? `Only ${stock} left in stock` : 'In Stock') : 'Out of Stock'}
              </span>
            </p>

            {/* 4. Selling price, original MRP with strikethrough, discount % */}
            <div className="pdp-price-block">
              <div className="detail-price-row">
                <p className="price">{formatPrice(pricePaise)}</p>
                {showDiscount && (
                  <>
                    <span className="detail-mrp-price" aria-label={`Original MRP ${formatPrice(mrpPaise)}`}>
                      MRP {formatPrice(mrpPaise)}
                    </span>
                    <span className="detail-discount-badge">{discountPercent}% OFF</span>
                  </>
                )}
              </div>
              <span className="pdp-tax-note">Inclusive of all taxes</span>
            </div>

            {product.certificate?.enabled &&
              product.certificate.title?.trim() &&
              product.certificate.number?.trim() && (
                <div
                  className="pdp-cert-badge"
                  aria-label={`${product.certificate.title} ${product.certificate.number}`}
                >
                  <ShieldCheck size={14} className="pdp-cert-badge-icon" aria-hidden="true" />
                  <span className="pdp-cert-badge-title">{product.certificate.title}</span>
                  <span className="pdp-cert-badge-number">{product.certificate.number}</span>
                </div>
              )}

            {/* 5. Compact Variant & Quantity Selector */}
            <div className="pdp-selectors-wrap">
              {product.variants.some((v) => Boolean(v.name?.trim())) && (
                <fieldset className="option-row pdp-option-row">
                  <legend>Pack Size / Variant</legend>
                  <div className="pdp-variant-pills">
                    {product.variants
                      .filter((v) => Boolean(v.name?.trim()))
                      .map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          disabled={v.stock <= 0}
                          aria-pressed={activeVariant?.id === v.id}
                          onClick={() => {
                            setSelectedVariantId(v.id);
                            setAdded(false);
                            setQuantity(1);
                          }}
                        >
                          <span>{v.name?.trim()}</span>
                          <small>{formatPrice(v.pricePaise)}</small>
                        </button>
                      ))}
                  </div>
                </fieldset>
              )}

              <div className="pdp-qty-row">
                <label htmlFor="pdp-qty-input" className="pdp-qty-label">
                  Quantity
                </label>
                <div className="pdp-qty-stepper">
                  <button
                    type="button"
                    className="pdp-qty-step-btn"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1 || stock <= 0}
                    onClick={() => {
                      setQuantity((q) => Math.max(1, q - 1));
                      setAdded(false);
                    }}
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    id="pdp-qty-input"
                    aria-label="Quantity"
                    type="number"
                    min={1}
                    max={Math.max(1, stock)}
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(
                        Math.max(1, Math.min(Math.max(1, stock), Number(e.target.value) || 1)),
                      );
                      setAdded(false);
                    }}
                  />
                  <button
                    type="button"
                    className="pdp-qty-step-btn"
                    aria-label="Increase quantity"
                    disabled={quantity >= stock || stock <= 0}
                    onClick={() => {
                      setQuantity((q) => Math.min(Math.max(1, stock), q + 1));
                      setAdded(false);
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <span className="pdp-qty-subtotal">
                  Subtotal: <strong>{formatPrice(lineSubtotalPaise)}</strong>
                </span>
              </div>
            </div>

            {/* 7. Side-by-side purchase buttons (ADD TO CART & BUY NOW) */}
            <div className="buy-row pdp-cta-row">
              <button
                type="button"
                className="primary-button pdp-btn-cart"
                disabled={stock <= 0 || buying}
                aria-busy={adding}
                onClick={() => void handleAdd()}
              >
                <ShoppingBag size={17} />
                {stock <= 0
                  ? 'Out of Stock'
                  : added
                    ? 'Added to Cart'
                    : adding
                      ? 'Adding…'
                      : 'Add to Cart'}
              </button>

              {stock > 0 && (
                <button
                  type="button"
                  className="primary-button pdp-btn-buy"
                  disabled={buying || adding}
                  onClick={() => void handleBuyNow()}
                >
                  <Zap size={17} />
                  {buying ? 'Proceeding…' : 'Buy Now'}
                </button>
              )}

              <button
                type="button"
                className="wishlist-toggle pdp-btn-wishlist"
                aria-pressed={wishlisted}
                aria-label="Save to wishlist"
                onClick={() => void handleWishlist()}
              >
                <Heart size={18} fill={wishlisted ? 'currentColor' : 'none'} />
              </button>
            </div>

            {added && (
              <p role="status" className="pdp-cart-status">
                Added to your bag.{' '}
                <Link className="text-link" to="/cart">
                  View Cart &rarr;
                </Link>
              </p>
            )}

            {/* ── BELOW PURCHASE CONTROLS: Delivery Details + Detailed Overview (See More / See Less) ── */}

            {/* 10. Delivery Details Card (real settings & pincode validation) */}
            <div className="pdp-delivery-card">
              <div className="pdp-delivery-head">
                <span className="pdp-delivery-title">
                  <Truck size={16} /> DTDC Delivery Details
                </span>
                <span className="pdp-delivery-free">
                  {pinQuote
                    ? `${pinQuote.tariffLabel} · ${formatPrice(pinQuote.shippingPaise)}`
                    : 'Rates by delivery PIN (₹28–₹58)'}
                </span>
              </div>

              <form onSubmit={(e) => void handleCheckPincode(e)} className="pdp-pincode-form">
                <div className="pdp-pincode-input-wrap">
                  <MapPin size={15} />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setPincodeError(null);
                    }}
                    placeholder="Enter 6-digit PIN code"
                    aria-label="Delivery PIN code"
                  />
                </div>
                <button type="submit" className="pdp-pincode-btn" disabled={pinChecking}>
                  {pinChecking ? 'Checking…' : 'Check'}
                </button>
              </form>

              {pincodeError && <p className="pdp-pincode-error">{pincodeError}</p>}

              <div className="pdp-delivery-notes">
                {pinQuote ? (
                  <p className="pdp-delivery-verified">
                    DTDC ({pinQuote.tariffLabel}) to PIN <strong>{pinQuote.pinCode}</strong>:{' '}
                    <strong>{formatPrice(pinQuote.shippingPaise)}</strong> · Estimated delivery:{' '}
                    <strong>{pinQuote.estimatedDelivery}</strong> (estimate, not guaranteed date).
                  </p>
                ) : checkedPincode ? (
                  <p className="pdp-delivery-verified">
                    Delivery available to PIN <strong>{checkedPincode}</strong> via DTDC.
                  </p>
                ) : (
                  <p>
                    Enter your 6-digit delivery PIN code to view exact DTDC B2C Smart Express shipping charges and estimated delivery time.
                  </p>
                )}
              </div>

              <div className="pdp-trust-grid">
                <div>
                  <ShieldCheck size={16} />
                  <span>Authentic Ayurvedic Care · Shri Shailam Pharmacy</span>
                </div>
                <div>
                  <Check size={16} />
                  <span>
                    {codAvailable
                      ? 'Cash on Delivery & Razorpay Secure Checkout'
                      : '100% Safe & Secure Online Payments'}
                  </span>
                </div>
              </div>
            </div>

            {/* 11. Product Overview, Ingredients, Benefits & Usage with functional See More / See Less */}
            <div className="pdp-description-card">
              <div className="pdp-description-header">
                <h2>Product Overview &amp; Ayurvedic Details</h2>
                {hasLongContent && (
                  <button
                    type="button"
                    className="pdp-see-more-btn"
                    aria-expanded={descExpanded}
                    onClick={() => setDescExpanded((prev) => !prev)}
                  >
                    {descExpanded ? (
                      <>
                        See Less <ChevronUp size={15} />
                      </>
                    ) : (
                      <>
                        See More <ChevronDown size={15} />
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className={`pdp-description-body ${descExpanded ? 'is-expanded' : 'is-compact'}`}>
                {product.shortDescription && (
                  <p className="pdp-short-desc">{product.shortDescription}</p>
                )}

                <div className="pdp-info-group">
                  <h3>Overview</h3>
                  <p>{product.description}</p>
                </div>

                {product.ingredients && (
                  <div className="pdp-info-group">
                    <h3>Ayurvedic Ingredients</h3>
                    <p>{product.ingredients}</p>
                  </div>
                )}

                {product.usage && (
                  <div className="pdp-info-group">
                    <h3>Benefits &amp; How to Use</h3>
                    <p>{product.usage}</p>
                  </div>
                )}

                <div className="pdp-info-group">
                  <h3>Quantity &amp; Packaging Details</h3>
                  <p>
                    {product.additionalDetails ||
                      (activeVariant?.name?.trim()
                        ? `Pack Size: ${activeVariant.name.trim()} · Prepared by Shri Shailam Ayurvedic Pharmacy, Nippani.`
                        : 'Prepared by Shri Shailam Ayurvedic Pharmacy, Nippani.')}
                  </p>
                </div>

                <div className="pdp-info-group">
                  <h3>Care &amp; Safety</h3>
                  <p>
                    {product.safetyInfo ||
                      'For external use only. Patch test before first use and store in a cool, dry place away from direct sunlight.'}
                  </p>
                </div>
              </div>

              {hasLongContent && (
                <div className="pdp-description-footer">
                  <button
                    type="button"
                    className="pdp-see-more-footer-btn"
                    aria-expanded={descExpanded}
                    onClick={() => setDescExpanded((prev) => !prev)}
                  >
                    {descExpanded ? (
                      <>
                        See Less <ChevronUp size={15} />
                      </>
                    ) : (
                      <>
                        See More <ChevronDown size={15} />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <p className="care-note">
              Safety Note: {product.safetyInfo || 'Read pack directions carefully before use. Perform a patch test prior to full application.'}{' '}
              <Link to="/info#shipping">View shipping &amp; return guide</Link>.
            </p>
          </div>
        </section>
      </main>

      <CustomerReviewsSection productId={product.id} productName={product.name} />

      {related.filter((p) => !p.name.includes('[Demo Placeholder]') && p.status === 'published').length > 0 && (
        <section className="collection pdp-related-collection">
          <div className="section-heading pdp-related-heading">
            <h2>Also in the Collection</h2>
          </div>
          <ProductGrid
            products={related
              .filter((p) => !p.name.includes('[Demo Placeholder]') && p.status === 'published')
              .slice(0, 4)}
          />
        </section>
      )}

      {/* ── Mobile Fixed Bottom Purchase Bar (Flipkart-style) ─── */}
      <div
        className="pdp-mobile-sticky-bar"
        role="region"
        aria-label="Quick purchase controls"
      >
        <div className="pdp-mobile-sticky-price">
          <span className="pdp-mobile-selling">{formatPrice(pricePaise)}</span>
          {showDiscount && (
            <span className="pdp-mobile-mrp">{formatPrice(mrpPaise)}</span>
          )}
        </div>

        <div className="pdp-mobile-sticky-actions">
          <button
            type="button"
            className="pdp-mobile-cart-btn"
            disabled={stock <= 0 || buying || adding}
            aria-busy={adding}
            onClick={() => void handleAdd()}
          >
            <ShoppingBag size={16} />
            <span>
              {stock <= 0 ? 'Out of Stock' : added ? 'Added' : adding ? 'Adding…' : 'Add to Cart'}
            </span>
          </button>

          {stock > 0 && (
            <button
              type="button"
              className="pdp-mobile-buy-btn"
              disabled={buying || adding}
              aria-busy={buying}
              onClick={() => void handleBuyNow()}
            >
              <Zap size={16} />
              <span>{buying ? 'Opening…' : 'Buy Now'}</span>
            </button>
          )}
        </div>
      </div>
    </>
  );
};
