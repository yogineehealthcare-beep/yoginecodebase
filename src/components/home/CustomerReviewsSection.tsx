import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, ChevronLeft, ChevronRight, MessageSquarePlus, ShieldAlert, Star, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  useProducts,
  usePublicSettings,
  useReviewEligibility,
  useReviews,
  useSubmitReview,
} from '../../hooks';
import { useAuthStore } from '../../stores';
import type { ReviewMedia } from '../../types';

export interface CustomerReviewsSectionProps {
  productId?: string;
  productName?: string;
}

export const CustomerReviewsSection: React.FC<CustomerReviewsSectionProps> = ({
  productId,
  productName,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { customer, isAuthenticated } = useAuthStore();

  const { data: productsRes } = useProducts({ perPage: 4 });
  const defaultProduct = (productsRes?.data ?? []).find(
    (p) => !p.name.includes('[Demo Placeholder]') && p.status === 'published',
  );
  const effectiveProductId = productId ?? defaultProduct?.id;
  const effectiveProductName = productName ?? defaultProduct?.name;

  const { data: reviewsRes, isLoading } = useReviews(
    productId ? { productId } : undefined,
  );
  const { data: eligibility, isLoading: loadingEligibility } = useReviewEligibility(
    effectiveProductId,
    isAuthenticated,
  );
  const { data: settings } = usePublicSettings();
  const submitMutation = useSubmitReview();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [eligibilityNotice, setEligibilityNotice] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const handledWriteReviewRef = useRef(false);

  const [lightboxMedia, setLightboxMedia] = useState<ReviewMedia | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [submittedPending, setSubmittedPending] = useState<{
    id: string;
    displayName: string;
    rating: number;
    title: string;
    body: string;
  }[]>(() => {
    try {
      const raw = sessionStorage.getItem('yh_pending_reviews');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Handle post-login redirect back (?writeReview=1) cleanly once
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (
      handledWriteReviewRef.current ||
      params.get('writeReview') !== '1' ||
      !isAuthenticated ||
      loadingEligibility ||
      !eligibility
    ) {
      return;
    }
    handledWriteReviewRef.current = true;

    const reviewsEl = document.getElementById('reviews');
    if (reviewsEl) {
      reviewsEl.scrollIntoView({ behavior: 'smooth' });
    }

    if (eligibility.eligible) {
      setEligibilityNotice(null);
      if (customer?.name && !displayName) {
        setDisplayName(customer.name);
      }
      setIsModalOpen(true);
    } else if (eligibility.reason === 'already_reviewed') {
      setEligibilityNotice(
        `You have already submitted a verified review for ${effectiveProductName || 'your delivered order'}.`,
      );
    } else if (eligibility.reason === 'purchase_required') {
      setEligibilityNotice(
        `Only customers with a delivered order containing ${effectiveProductName || 'this product'} can submit a verified review.`,
      );
    }
  }, [
    location.search,
    isAuthenticated,
    loadingEligibility,
    eligibility,
    customer?.name,
    displayName,
    effectiveProductName,
  ]);

  const reviews = reviewsRes?.data || [];
  const stats = reviewsRes?.stats || {
    averageRating: 0,
    totalReviews: reviews.length,
    ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };

  const handleOpenWriteReview = () => {
    setEligibilityNotice(null);

    if (!isAuthenticated || !customer) {
      const params = new URLSearchParams(location.search);
      params.set('writeReview', '1');
      const returnPath = `${location.pathname}?${params.toString()}#reviews`;
      toast('Please sign in to submit a verified purchase review.');
      navigate(`/login?redirect=${encodeURIComponent(returnPath)}`, {
        state: { from: returnPath },
      });
      return;
    }

    if (eligibility && !eligibility.eligible) {
      const msg =
        eligibility.reason === 'already_reviewed'
          ? `You have already submitted a review for your delivered order of ${effectiveProductName || 'this product'}.`
          : `Only customers who have purchased and received ${effectiveProductName || 'this product'} (Delivered order) can submit a review.`;
      setEligibilityNotice(msg);
      toast.error(msg);
      return;
    }

    if (customer.name && !displayName) {
      setDisplayName(customer.name);
    }
    setIsModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selected = Array.from(e.target.files).slice(0, 3);
      setFiles(selected);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!isAuthenticated || !customer) {
      handleOpenWriteReview();
      return;
    }

    if (displayName.trim().length < 2) {
      setFormError('Please provide your name (at least 2 characters).');
      return;
    }
    if (title.trim().length < 3) {
      setFormError('Please provide a descriptive review title.');
      return;
    }
    if (body.trim().length < 10) {
      setFormError('Please write a detailed review of at least 10 characters.');
      return;
    }

    try {
      const created = await submitMutation.mutateAsync({
        productId: effectiveProductId,
        orderId: eligibility?.eligibleOrderId ?? undefined,
        displayName: displayName.trim(),
        rating,
        title: title.trim(),
        body: body.trim(),
        media: files.length > 0 ? files : undefined,
      });

      setSubmittedPending((prev) => {
        const next = [
          {
            id: created.id,
            displayName: created.displayName,
            rating: created.rating,
            title: created.title,
            body: created.body,
          },
          ...prev,
        ];
        try {
          sessionStorage.setItem('yh_pending_reviews', JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });

      setFormSuccess(
        'Thank you! Your verified purchase review has been submitted and is awaiting admin moderation.',
      );
      setTitle('');
      setBody('');
      setFiles([]);

      window.setTimeout(() => {
        setIsModalOpen(false);
        setFormSuccess(null);
      }, 2400);
    } catch (err: any) {
      setFormError(
        err?.response?.data?.message ||
          err?.message ||
          'Unable to submit review. Please ensure you have a delivered order for this product.',
      );
    }
  };

  const cmsReviews = settings?.cmsConfig?.reviewsSection;
  const reviewsEyebrow = cmsReviews?.eyebrow?.trim() || 'CUSTOMER REVIEWS';
  const reviewsTitle = cmsReviews?.title?.trim() || 'Verified Customer Reviews';

  const scrollToReview = (idx: number) => {
    const track = carouselRef.current;
    if (!track || reviews.length === 0) return;
    const clamped = Math.max(0, Math.min(reviews.length - 1, idx));
    const card = track.children[clamped] as HTMLElement | undefined;
    if (card) {
      track.scrollTo({ left: card.offsetLeft, behavior: 'smooth' });
      setActiveSlide(clamped);
    }
  };

  const handleTrackScroll = () => {
    const track = carouselRef.current;
    if (!track || track.children.length === 0) return;
    const first = track.children[0] as HTMLElement;
    const step = Math.max(1, first.offsetWidth + 14);
    const idx = Math.round(track.scrollLeft / step);
    setActiveSlide(Math.max(0, Math.min(reviews.length - 1, idx)));
  };

  return (
    <section className="reviews-section" id="reviews">
      <div className="reviews-header-block">
        <div className="reviews-header-title-wrap">
          <span className="eyebrow">{reviewsEyebrow}</span>
          <h2>{reviewsTitle}</h2>
        </div>

        <div className="reviews-header-actions">
          <div className="reviews-summary-card">
            <span className="reviews-score-compact">
              {stats.totalReviews > 0 ? stats.averageRating.toFixed(1) : '—'}
            </span>
            <div>
              <div className="reviews-stars-row">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    size={13}
                    fill={stats.totalReviews > 0 && s <= Math.round(stats.averageRating) ? '#c79f47' : 'none'}
                    color="#c79f47"
                  />
                ))}
              </div>
              <span className="reviews-count-label">
                {stats.totalReviews > 0
                  ? `${stats.totalReviews} ${stats.totalReviews === 1 ? 'review' : 'reviews'}`
                  : 'No reviews yet'}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="primary-button reviews-write-btn"
            onClick={handleOpenWriteReview}
          >
            <MessageSquarePlus size={15} /> Write Review
          </button>
        </div>
      </div>

      {eligibilityNotice && (
        <div role="status" className="reviews-notice-box">
          <ShieldAlert size={16} />
          <span>{eligibilityNotice}</span>
        </div>
      )}

      {/* ── Reviews submitted in this session awaiting Admin approval ── */}
      {submittedPending.filter((sp) => !reviews.some((r) => r.id === sp.id)).length > 0 && (
        <div className="reviews-pending-list">
          {submittedPending
            .filter((sp) => !reviews.some((r) => r.id === sp.id))
            .map((sp) => (
              <div key={sp.id} className="reviews-pending-item">
                <div>
                  <strong>{sp.title}</strong>{' '}
                  <span className="reviews-pending-pill">Pending Approval</span>
                  <p>
                    &ldquo;{sp.body}&rdquo; &mdash; {sp.displayName} ({sp.rating}/5)
                  </p>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* ── Compact Horizontal Scrolling Reviews Carousel ── */}
      {isLoading ? (
        <div className="reviews-empty-box">Loading verified reviews...</div>
      ) : reviews.length === 0 ? (
        <div className="reviews-empty-box">
          <p>No reviews published yet. Delivered customers can share their feedback first.</p>
          <button
            type="button"
            className="primary-button reviews-write-btn"
            onClick={handleOpenWriteReview}
          >
            Write the First Review
          </button>
        </div>
      ) : (
        <div className="reviews-carousel-wrap">
          <div
            ref={carouselRef}
            onScroll={handleTrackScroll}
            className="reviews-carousel-track"
            role="region"
            aria-label="Customer reviews carousel"
          >
            {reviews.map((rev) => {
              const isVerifiedPurchase = Boolean(rev.isVerifiedPurchase ?? rev.isVerifiedBuyer);
              return (
                <article key={rev.id} className="review-item-card">
                  <div>
                    <div className="review-card-meta">
                      <div className="reviews-stars-row">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={13}
                            fill={s <= rev.rating ? '#c79f47' : 'none'}
                            color="#c79f47"
                          />
                        ))}
                      </div>
                      <time>
                        {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </time>
                    </div>

                    <h4>{rev.title}</h4>
                    <p className="review-card-excerpt">{rev.body}</p>
                  </div>

                  <div className="review-card-footer">
                    <div className="review-author">
                      <span>{rev.displayName}</span>
                      {isVerifiedPurchase && (
                        <span className="verified-tag">
                          <CheckCircle2 size={10} /> Verified
                        </span>
                      )}
                    </div>

                    {rev.media && rev.media.length > 0 && (
                      <div className="review-media-gallery">
                        {rev.media.slice(0, 2).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setLightboxMedia(m)}
                            className="review-media-trigger"
                            aria-label="View review attachment"
                          >
                            {m.mediaType === 'video' ? (
                              <span className="review-media-thumb review-media-video-pill">▶</span>
                            ) : (
                              <img
                                src={m.thumbnailPath || m.filePath}
                                alt={m.caption || rev.title}
                                className="review-media-thumb"
                              />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {reviews.length > 1 && (
            <div className="reviews-carousel-controls">
              <button
                type="button"
                className="reviews-nav-btn"
                aria-label="Previous review"
                disabled={activeSlide === 0}
                onClick={() => scrollToReview(activeSlide - 1)}
              >
                <ChevronLeft size={14} />
              </button>
              <div className="reviews-dots" role="tablist" aria-label="Review slides">
                {reviews.map((r, idx) => (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={activeSlide === idx}
                    aria-label={`Review ${idx + 1}`}
                    className={`reviews-dot ${activeSlide === idx ? 'is-active' : ''}`}
                    onClick={() => scrollToReview(idx)}
                  />
                ))}
              </div>
              <button
                type="button"
                className="reviews-nav-btn"
                aria-label="Next review"
                disabled={activeSlide >= reviews.length - 1}
                onClick={() => scrollToReview(activeSlide + 1)}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Review Submission Modal ── */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-review-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(36, 35, 33, 0.75)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            style={{
              background: 'var(--chalk)',
              maxWidth: '560px',
              width: '100%',
              borderRadius: '4px',
              border: '1px solid var(--line)',
              padding: '32px',
              position: 'relative',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              style={{
                position: 'absolute',
                top: '18px',
                right: '18px',
                border: 0,
                background: 'none',
                cursor: 'pointer',
                color: '#666',
              }}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>

            <span className="eyebrow" style={{ color: '#7f6d57', marginBottom: '8px' }}>
              VERIFIED PURCHASE REVIEW
            </span>
            <h3 id="write-review-title" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: '28px', marginBottom: '12px' }}>
              Share Your Yoginee Experience
            </h3>
            {effectiveProductName && (
              <p style={{ fontSize: '13px', color: '#6b6154', marginBottom: '16px' }}>
                Reviewing: <strong>{effectiveProductName}</strong>
              </p>
            )}

            {formSuccess ? (
              <div style={{ padding: '20px', background: '#e3ebd8', border: '1px solid #c2d6b0', color: '#2d5e21', borderRadius: '4px' }}>
                <CheckCircle2 size={24} style={{ marginBottom: '8px' }} />
                <p style={{ fontSize: '15px', fontWeight: 600 }}>{formSuccess}</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
                {formError && (
                  <div style={{ padding: '12px 14px', background: '#fae4e1', border: '1px solid #f3b9b4', color: '#a02319', fontSize: '14px', borderRadius: '4px' }}>
                    {formError}
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Rating
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setRating(s)}
                        onMouseEnter={() => setHoverRating(s)}
                        onMouseLeave={() => setHoverRating(0)}
                        style={{ border: 0, background: 'none', cursor: 'pointer', padding: '4px' }}
                        aria-label={`Rate ${s} out of 5 stars`}
                      >
                        <Star
                          size={24}
                          fill={(hoverRating || rating) >= s ? '#c79f47' : 'none'}
                          color="#c79f47"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="review-name" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Your Name
                  </label>
                  <input
                    id="review-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Priya Patil"
                    style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--line)', background: '#fff', fontSize: '15px' }}
                  />
                </div>

                <div>
                  <label htmlFor="review-title" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Review Headline
                  </label>
                  <input
                    id="review-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. The comb cap makes scalp application so easy"
                    style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--line)', background: '#fff', fontSize: '15px' }}
                  />
                </div>

                <div>
                  <label htmlFor="review-body" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Your Review
                  </label>
                  <textarea
                    id="review-body"
                    required
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Describe how this product worked for your daily ritual..."
                    style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--line)', background: '#fff', fontSize: '15px' }}
                  />
                </div>

                <div>
                  <label htmlFor="review-media" style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Attach Photos or Short Video (Optional, max 3)
                  </label>
                  <input
                    id="review-media"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,video/mp4"
                    onChange={handleFileChange}
                    style={{ fontSize: '14px' }}
                  />
                  {files.length > 0 && (
                    <small style={{ color: '#555', display: 'block', marginTop: '4px' }}>
                      Selected: {files.map((f) => f.name).join(', ')}
                    </small>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    style={{ padding: '10px 18px', border: '1px solid var(--line)', background: 'transparent', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={submitMutation.isPending}
                    style={{ padding: '10px 24px' }}
                  >
                    {submitMutation.isPending ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── Media Lightbox Modal ── */}
      {lightboxMedia && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.9)',
            zIndex: 110,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={() => setLightboxMedia(null)}
        >
          <div style={{ position: 'relative', maxWidth: '800px', maxHeight: '80vh' }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              style={{
                position: 'absolute',
                top: '-40px',
                right: '0',
                color: '#fff',
                border: 0,
                background: 'none',
                cursor: 'pointer',
              }}
              aria-label="Close photo preview"
            >
              <X size={28} />
            </button>
            {lightboxMedia.mediaType === 'video' ? (
              <video src={lightboxMedia.filePath} controls autoPlay style={{ maxWidth: '100%', maxHeight: '80vh' }} />
            ) : (
              <img
                src={lightboxMedia.filePath}
                alt={lightboxMedia.caption || 'Review photo attachment'}
                style={{ maxWidth: '100%', maxHeight: '80vh', objectFit: 'contain' }}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};
