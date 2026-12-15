import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShoppingBag, Tag, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useProducts } from '../../hooks';
import { useCartStore, useUIStore } from '../../stores';
import { formatPrice } from '../../utils';
import { Button, Drawer, EmptyState } from '../ui';
import { CartItemRow } from './CartItem';

export const CartDrawer: React.FC = () => {
  const navigate = useNavigate();
  const isOpen = useUIStore((s) => s.isCartDrawerOpen);
  const closeCartDrawer = useUIStore((s) => s.closeCartDrawer);

  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const couponDiscountPaise = useCartStore((s) => s.couponDiscountPaise);
  const subtotalPaise = useCartStore((s) => s.subtotalPaise);
  const shippingPaise = useCartStore((s) => s.shippingPaise);
  const totalPaise = useCartStore((s) => s.totalPaise);
  const itemCount = useCartStore((s) => s.itemCount);
  const isLoading = useCartStore((s) => s.isSyncing || s.isLoading);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);

  const { data: productsRes } = useProducts({ perPage: 100 }, isOpen || items.length > 0);
  const [couponInput, setCouponInput] = useState('');

  const productMap = new Map(productsRes?.data.map((p) => [p.id, p]) ?? []);

  const handleApplyCoupon = async (e: React.FormEvent) => {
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
    <Drawer
      isOpen={isOpen}
      onClose={closeCartDrawer}
      side="right"
      title={`Your Cart (${itemCount})`}
    >
      {items.length === 0 ? (
        <div className="p-5 h-full flex items-center justify-center">
          <EmptyState
            icon={<ShoppingBag className="h-7 w-7" />}
            title="Your cart is empty"
            description="Browse our Ayurvedic formulations and add items to get started."
            actionLabel="Explore Products"
            onAction={() => {
              closeCartDrawer();
              navigate('/products');
            }}
          />
        </div>
      ) : (
        <div className="flex flex-col h-full">
          <div className="flex-1 overflow-y-auto px-5 py-2">
            {items.map((item) => (
              <CartItemRow
                key={item.id}
                item={item}
                product={productMap.get(item.productId)}
                compact
                onUpdateQuantity={(id, qty) => void updateQuantity(id, qty)}
                onRemove={(id) => void removeItem(id)}
              />
            ))}
          </div>

          {/* Summary & Coupon Footer */}
          <div className="border-t border-border bg-gray-50 p-5 space-y-3.5">
            {couponCode ? (
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-emerald-800">
                  <Tag className="h-3.5 w-3.5" /> {couponCode} applied (-
                  {formatPrice(couponDiscountPaise)})
                </span>
                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  className="text-emerald-700 hover:text-error cursor-pointer"
                  aria-label="Remove coupon"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter offer code"
                  className="flex-1 h-9 rounded-lg border border-border bg-white px-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
                <Button type="submit" size="sm" variant="outline" loading={isLoading}>
                  Apply Code
                </Button>
              </form>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-text-secondary">
                <span>Subtotal</span>
                <span>{formatPrice(subtotalPaise)}</span>
              </div>
              {couponDiscountPaise > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon Discount</span>
                  <span>-{formatPrice(couponDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between text-text-secondary">
                <span>Shipping</span>
                <span>{shippingPaise === 0 ? 'FREE' : formatPrice(shippingPaise)}</span>
              </div>
              <div className="flex justify-between font-bold text-base text-text-primary pt-2 border-t border-border">
                <span>Payable Total</span>
                <span>{formatPrice(totalPaise)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button
                variant="outline"
                onClick={() => {
                  closeCartDrawer();
                  navigate('/cart');
                }}
              >
                View Cart
              </Button>
              <Button
                variant="primary"
                rightIcon={<ArrowRight className="h-4 w-4" />}
                onClick={() => {
                  closeCartDrawer();
                  navigate('/checkout');
                }}
              >
                Checkout
              </Button>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
};
