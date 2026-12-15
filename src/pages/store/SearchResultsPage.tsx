import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ProductGrid } from '../../components/product';
import { EmptyState } from '../../components/ui';
import { useProducts } from '../../hooks';

export const SearchResultsPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q') ?? '';
  const { data, isLoading } = useProducts({ search: q, perPage: 24 });

  return (
    <div className="page-shell listing-shell space-y-3">
      <div className="listing-compact-header pb-2 border-b border-border">
        <div className="listing-title-row">
          <h1
            className="text-xl sm:text-2xl font-bold text-text-primary m-0"
            style={{ fontFamily: "'Times New Roman', Times, serif" }}
          >
            {q ? `Search results for "${q}"` : 'Search Products'}
          </h1>
          {data && (
            <span className="listing-count-pill">
              {data.meta.total} {data.meta.total === 1 ? 'item' : 'items'}
            </span>
          )}
        </div>
      </div>

      {!isLoading && data && data.data.length === 0 ? (
        <EmptyState
          title="No matching products found"
          description="Try another keyword such as Bhringraj, Ashwagandha, Serum, or Triphala."
          actionLabel="View All Products"
          onAction={() => navigate('/products')}
        />
      ) : (
        <ProductGrid products={data?.data ?? []} loading={isLoading} />
      )}
    </div>
  );
};
