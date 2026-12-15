import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ProductVisual } from '../../components/product';
import { useProducts } from '../../hooks';
import { useCartStore } from '../../stores';
import { calcDiscountPercent, formatPrice } from '../../utils';

/**
 * Exact visual port of Horizons `apps/web/src/components/cart-content.tsx`
 * wired to Antigravity's integer-paise CartStore, coupons, and `/checkout` flow.
 */
export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const couponDiscountPaise = useCartStore((s) => s.couponDiscountPaise);
  const subtotalPaise = useCartStore((s) => s.subtotalPaise);
  const priceChanges = useCartStore((s) => s.priceChanges);
  const isLoading = useCartStore((s) => s.isLoading);
  const lastSyncedAt = useCartStore((s) => s.lastSyncedAt);
  const revalidateCart = useCartStore((s) => s.revalidateCart);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);

  const { data: productsRes } = useProducts({ perPage: 100 });
  const productMap = new Map(productsRes?.data.map((p) => [p.id, p]) ?? []);
  const [couponInput, setCouponInput] = useState('');

  useEffect(() => {
    if (Date.now() - lastSyncedAt > 10_000) {
      void revalidateCart();
    }
  }, [lastSyncedAt, revalidateCart]);

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    try {
      await applyCoupon(couponInput);
      toast.success(`Coupon ${couponInput.toUpperCase()} applied`);
      setCouponInput('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid coupon');
    }
  };

  return (
    <main className="page-shell">
      <span className="eyebrow">Your everyday rituals</span>
      <h1>
        Your <em>bag.</em>
      </h1>

      {priceChanges && priceChanges.length > 0 && (
        <div className="mb-6 p-4 border border-[var(--line)] bg-[#e8e3da] text-xs">
          <strong>Prices updated to current catalogue rates:</strong>{' '}
          {priceChanges
            .map((p) => `${p.productName} (${formatPrice(p.oldPricePaise)} → ${formatPrice(p.newPricePaise)})`)
            .join(', ')}
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <p>Opening your bag…</p>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <h2>A little care awaits.</h2>
          <p>Find your next everyday essential.</p>
          <Link className="primary-button" to="/shop">
            Explore the collection
          </Link>
        </div>
      ) : (
        <div className="cart-layout">
          <div>
            {items.map((l) => {
              const prod = productMap.get(l.productId);
              const variant = l.variantId
                ? prod?.variants.find((v) => v.id === l.variantId)
                : undefined;
              const unitMrp = variant ? variant.mrpPaise : prod?.mrpPaise ?? l.mrpPaise ?? l.pricePaise;
              const unitDiscount = calcDiscountPercent(unitMrp, l.pricePaise);
              return (
                <article className="cart-line" key={l.id}>
                  {prod?.images[0] ? (
                    <img src={prod.images[0]} width={110} height={110} alt={prod.name} />
                  ) : (
                    <div className="w-[110px] h-[110px] shrink-0 overflow-hidden bg-[#e7e3db]">
                      <ProductVisual
                        name={prod?.name ?? 'Product'}
                        categoryId={prod?.categoryId}
                        variantLabel={variant?.name?.trim() || undefined}
                      />
                    </div>
                  )}

                  <div>
                    <h2>{prod?.name ?? 'Ayurvedic Product'}</h2>
                    {variant?.name?.trim() && <p>{variant.name.trim()}</p>}
                    <div className="product-price-block">
                      <span className="product-selling-price">{formatPrice(l.pricePaise)}</span>
                      {unitMrp > l.pricePaise && unitDiscount > 0 && (
                        <>
                          <span className="product-mrp-price">{formatPrice(unitMrp)}</span>
                          <span className="product-discount-badge">{unitDiscount}% OFF</span>
                        </>
                      )}
                    </div>
                    <div className="quantity-controls">
                      <button
                        type="button"
                        aria-label={`Decrease ${prod?.name ?? 'item'} quantity`}
                        onClick={() =>
                          void updateQuantity(l.id, l.quantity - 1).catch((err) =>
                            toast.error(err instanceof Error ? err.message : 'Unable to update quantity'),
                          )
                        }
                      >
                        −
                      </button>
                      <span>{l.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${prod?.name ?? 'item'} quantity`}
                        onClick={() =>
                          void updateQuantity(l.id, l.quantity + 1).catch((err) =>
                            toast.error(err instanceof Error ? err.message : 'Unable to update quantity'),
                          )
                        }
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="remove"
                        onClick={() =>
                          void removeItem(l.id).catch((err) =>
                            toast.error(err instanceof Error ? err.message : 'Unable to remove item'),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="cart-summary">
            <span className="eyebrow">Order summary</span>

            <div className="summary-total">
              <span>Subtotal</span>
              <strong>{formatPrice(subtotalPaise)}</strong>
            </div>

            {couponCode ? (
              <div className="flex items-center justify-between text-xs mb-4 pb-3 border-b border-[var(--line)]">
                <span>
                  Coupon <strong>{couponCode}</strong> (-{formatPrice(couponDiscountPaise)})
                </span>
                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  className="underline"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleCoupon} className="flex gap-2 mb-5">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter offer code"
                  className="flex-1 bg-transparent border-b border-[var(--line)] py-2 text-xs focus:outline-none"
                />
                <button type="submit" className="text-xs underline">
                  Apply Code
                </button>
              </form>
            )}

            <div className="flex justify-between text-xs mb-2">
              <span>DTDC Delivery</span>
              <span>Calculated at checkout by delivery PIN</span>
            </div>
            <div className="summary-total">
              <span>Subtotal payable</span>
              <strong>{formatPrice(Math.max(0, subtotalPaise - couponDiscountPaise))}</strong>
            </div>

            <p>Exact DTDC B2C Smart Express rate and estimated delivery duration are shown at checkout.</p>
            <button
              type="button"
              className="primary-button"
              onClick={() => navigate('/checkout')}
            >
              Continue to checkout &rarr;
            </button>
            <Link to="/shop" className="text-link">
              Continue exploring
            </Link>
          </aside>
        </div>
      )}
    </main>
  );
};
