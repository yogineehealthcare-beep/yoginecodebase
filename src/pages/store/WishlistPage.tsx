import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { ProductVisual } from '../../components/product';
import { getWishlistService } from '../../services';
import { useWishlistStore } from '../../stores';
import { formatPrice } from '../../utils';

/**
 * Exact visual port of Horizons `apps/web/src/components/wishlist/wishlist-content.tsx`
 * wired to Antigravity's WishlistStore.
 */
export const WishlistPage: React.FC = () => {
  const productIds = useWishlistStore((s) => s.productIds);
  const toggleItem = useWishlistStore((s) => s.toggleItem);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['wishlist', 'products', productIds],
    queryFn: () => getWishlistService().getAll(),
  });

  return (
    <main className="page-shell">
      <span className="eyebrow">Saved for later</span>
      <h1>
        Your <em>wishlist.</em>
      </h1>

      {isLoading ? (
        <p>Loading your saved rituals…</p>
      ) : products.length === 0 ? (
        <div className="empty-state">
          <h2>Nothing saved yet.</h2>
          <p>Tap the heart on any product to keep it here.</p>
          <Link className="primary-button" to="/shop">
            Explore the collection
          </Link>
        </div>
      ) : (
        <div className="wishlist-grid">
          {products.map((item) => {
            const defVar = item.variants.find((v) => v.isDefault) ?? item.variants[0];
            const price = defVar ? defVar.pricePaise : item.pricePaise;
            return (
              <article key={item.id} className="wishlist-card">
                <Link to={`/product/${item.slug}`}>
                  {item.images[0] ? (
                    <img
                      src={item.images[0]}
                      alt={item.name}
                      width={300}
                      height={300}
                      loading="lazy"
                    />
                  ) : (
                    <div className="aspect-square w-full bg-[#e7e3db] overflow-hidden">
                      <ProductVisual
                        name={item.name}
                        categoryId={item.categoryId}
                        variantLabel={defVar?.name?.trim() || undefined}
                      />
                    </div>
                  )}
                </Link>
                <div>
                  <h3>
                    <Link to={`/product/${item.slug}`}>{item.name}</Link>
                  </h3>
                  <span>{formatPrice(price)}</span>
                  <button
                    type="button"
                    className="text-link"
                    onClick={async () => {
                      await toggleItem(item.id);
                      toast.success('Removed from wishlist');
                    }}
                  >
                    <Trash2 size={15} /> Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
};
