import React from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import type { CartItem as CartItemType, Product } from '../../types';
import { lineTotal } from '../../utils';
import { ProductVisual } from '../product/ProductVisual';
import { PriceDisplay, QuantitySelector } from '../ui';

export interface CartItemRowProps {
  item: CartItemType;
  product?: Product;
  onUpdateQuantity: (itemId: string, qty: number) => void;
  onRemove: (itemId: string) => void;
  compact?: boolean;
}

export const CartItemRow: React.FC<CartItemRowProps> = ({
  item,
  product,
  onUpdateQuantity,
  onRemove,
  compact = false,
}) => {
  const variant = item.variantId
    ? product?.variants.find((v) => v.id === item.variantId)
    : undefined;
  const maxStock = variant ? variant.stock : (product?.stock ?? 99);

  return (
    <div className="flex gap-3 py-3 border-b border-border last:border-b-0">
      <Link
        to={product ? `/products/${product.slug}` : '/products'}
        className={
          compact
            ? 'h-16 w-16 rounded-lg overflow-hidden border border-border shrink-0'
            : 'h-20 w-20 sm:h-24 sm:w-24 rounded-lg overflow-hidden border border-border shrink-0'
        }
      >
        <ProductVisual
          image={product?.images[0]}
          name={product?.name ?? 'Product'}
          categoryId={product?.categoryId}
          variantLabel={variant?.name?.trim() || undefined}
        />
      </Link>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={product ? `/products/${product.slug}` : '/products'}
              className="text-sm font-semibold text-text-primary hover:text-primary line-clamp-1"
            >
              {product?.name ?? 'Ayurvedic Product'}
            </Link>
            {variant?.name?.trim() && (
              <p className="text-xs text-text-secondary mt-0.5">Pack: {variant.name.trim()}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label="Remove item"
            className="p-1 text-text-secondary hover:text-error transition-colors cursor-pointer shrink-0"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <QuantitySelector
            size="sm"
            value={item.quantity}
            max={maxStock}
            onChange={(qty) => onUpdateQuantity(item.id, qty)}
          />
          <PriceDisplay
            pricePaise={lineTotal(item.pricePaise, item.quantity)}
            mrpPaise={lineTotal(item.mrpPaise, item.quantity)}
            size="sm"
          />
        </div>
      </div>
    </div>
  );
};
