import React from 'react';
import { useCategories } from '../../hooks';
import type { Product } from '../../types';
import { Skeleton } from '../ui';
import { ProductCard } from './ProductCard';

export interface ProductGridProps {
  products: Product[];
  loading?: boolean;
  skeletonCount?: number;
  gridClassName?: string;
}

/**
 * Exact visual port of Horizons `apps/web/src/components/product-grid.tsx`.
 */
export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  loading = false,
  skeletonCount = 4,
  gridClassName,
}) => {
  const { data: categories } = useCategories();
  const categoryMap = new Map(categories?.map((c) => [c.id, c.name]) ?? []);
  const gridClasses = gridClassName ? `product-grid ${gridClassName}` : 'product-grid';

  if (loading) {
    return (
      <div className={gridClasses}>
        {Array.from({ length: skeletonCount }).map((_, i) => (
          <Skeleton key={i} variant="productCard" />
        ))}
      </div>
    );
  }

  return (
    <div className={gridClasses}>
      {products.map((p, i) => (
        <ProductCard
          key={p.id}
          product={p}
          index={i}
          categoryName={categoryMap.get(p.categoryId)}
        />
      ))}
    </div>
  );
};
