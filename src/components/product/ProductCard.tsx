import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Star, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore, useCartStore } from '../../stores';
import type { Product } from '../../types';
import { calcDiscountPercent, formatPrice } from '../../utils';
import { ProductVisual } from './ProductVisual';

export interface ProductCardProps {
  product: Product;
  index?: number;
  categoryName?: string;
  className?: string;
}

const badgeLabel: Record<string, string> = {
  bestseller: 'Best Seller',
  new: 'New',
  sale: 'Offer',
  limited: 'Limited',
};

/**
 * Exact visual port of Horizons `<article className="product-card">`
 * wired to Antigravity Product domain model, integer-paise formatting,
 * and quick Add to Cart + Buy Now actions.
 */
export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  categoryName,
  className,
}) => {
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState(false);
  const [added, setAdded] = useState(false);

  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];
  const activePrice = defaultVariant ? defaultVariant.pricePaise : product.pricePaise;
  const activeMrp = defaultVariant ? defaultVariant.mrpPaise : product.mrpPaise;
  const discountPercent = calcDiscountPercent(activeMrp, activePrice);
  const showDiscount = activeMrp > activePrice && discountPercent > 0;
  const availableStock = defaultVariant ? defaultVariant.stock : product.stock;
  const ribbon = product.badge ? badgeLabel[product.badge] : '';

  const eyebrowLabel =
    categoryName === 'Ayurvedic Wellness' || product.name.includes('Wellness')
      ? 'Daily wellbeing'
      : categoryName || 'The haircare ritual';

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (availableStock <= 0 || adding || buying) return;
    setAdding(true);
    try {
      await addItem(product.id, defaultVariant?.id, 1);
      setAdded(true);
      toast.success(`${product.name} added to bag`);
      window.setTimeout(() => setAdded(false), 1800);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add item to bag');
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (availableStock <= 0 || buying || adding) return;
    setBuying(true);
    const checkoutTarget = `/checkout?mode=buy_now&productId=${encodeURIComponent(product.id)}&variantId=${encodeURIComponent(defaultVariant?.id ?? '')}&qty=1`;
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(checkoutTarget)}`);
    } else {
      navigate(checkoutTarget);
    }
    setBuying(false);
  };

  return (
    <article className={className ? `product-card ${className}` : 'product-card'}>
      <Link to={`/product/${product.slug}`} className="product-image">
        {ribbon && <span className="product-ribbon">{ribbon}</span>}
        <div className="product-image-stage">
          {product.desktopCardImage || product.mobileCardImage || product.images[0] ? (
            <picture className="product-card-picture">
              {(product.mobileCardImage || product.images[0]) && (
                <source
                  media="(max-width: 700px)"
                  srcSet={product.mobileCardImage || product.images[0]}
                />
              )}
              <img
                src={product.desktopCardImage || product.images[0] || product.mobileCardImage || ''}
                alt={product.name}
                width={936}
                height={1024}
                loading="lazy"
              />
            </picture>
          ) : (
            <ProductVisual
              name={product.name}
              categoryId={product.categoryId}
              variantLabel={defaultVariant?.name?.trim() || undefined}
            />
          )}
        </div>
      </Link>
      <span className="eyebrow">{eyebrowLabel}</span>
      <div className="product-caption">
        <h3>
          <Link to={`/product/${product.slug}`}>{product.name}</Link>
        </h3>
        {defaultVariant?.name?.trim() && (
          <span className="product-variant-text">{defaultVariant.name.trim()}</span>
        )}
        {(product.averageRating ?? 0) > 0 && (product.reviewCount ?? 0) > 0 && (
          <div className="product-rating-row" aria-label={`Rated ${product.averageRating?.toFixed(1)} out of 5`}>
            <Star size={12} fill="#c79f47" color="#c79f47" />
            <span>{product.averageRating?.toFixed(1)}</span>
            <small>({product.reviewCount})</small>
          </div>
        )}
        <div className="product-price-block" aria-label={`Price ${formatPrice(activePrice)}`}>
          <span className="product-selling-price">{formatPrice(activePrice)}</span>
          {showDiscount && (
            <>
              <span className="product-mrp-price">{formatPrice(activeMrp)}</span>
              <span className="product-discount-badge">{discountPercent}% OFF</span>
            </>
          )}
        </div>
      </div>
      <div className="product-card-actions">
        <button
          type="button"
          className="card-btn card-btn-buy"
          disabled={availableStock <= 0 || buying || adding}
          onClick={(e) => void handleBuyNow(e)}
        >
          <Zap size={14} />
          {availableStock <= 0 ? 'Out of stock' : buying ? 'Loading...' : 'Buy Now'}
        </button>
        <button
          type="button"
          className="card-btn card-btn-cart"
          disabled={availableStock <= 0 || adding || buying}
          onClick={(e) => void handleAddToCart(e)}
        >
          <ShoppingBag size={14} />
          {adding ? 'Adding...' : added ? 'Added' : 'Add to Cart'}
        </button>
      </div>
    </article>
  );
};
