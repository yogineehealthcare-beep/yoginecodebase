import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductGrid } from '../../components/product';
import { useCategories, useProducts, usePublicSettings } from '../../hooks';
import {
  buildBreadcrumbNode,
  buildOrganizationAndBrandNodes,
  buildProductNode,
  OFFICIAL_SITE_ORIGIN,
  OFFICIAL_SITE_URL,
  toAbsoluteSiteUrl,
  usePageSeo,
} from '../../utils/seo';

/**
 * Storefront All Products / Category Catalog Page.
 * Uses only the global header search bar cleanly and compact category tabs
 * so product cards and purchase actions appear immediately above the fold.
 */
export const ProductListingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const categoryParam = searchParams.get('category') || 'all';
  const qParam = searchParams.get('q') || '';

  const { data: settings } = usePublicSettings();
  const { data: categories = [] } = useCategories();
  const { data: result, isLoading } = useProducts({ perPage: 200 });
  const allProducts = (result?.data ?? []).filter(
    (p) => !p.name.includes('[Demo Placeholder]') && p.status === 'published',
  );

  usePageSeo({
    title: 'Shop Yoginee Bhringa Hair Oil & Ayurvedic Formulations | Yoginee Healthcare',
    description:
      'Browse official Ayurvedic haircare products from Yoginee Healthcare, including Yoginee Bhringa Hair Oil by Shri Shailam Ayurvedic Pharmacy.',
    canonicalUrl: `${OFFICIAL_SITE_ORIGIN}/shop`,
    ogType: 'website',
    ogImage: toAbsoluteSiteUrl(allProducts[0]?.desktopCardImage || allProducts[0]?.images?.[0]),
    structuredDataGraph: [
      ...buildOrganizationAndBrandNodes(settings),
      buildBreadcrumbNode([
        { name: 'Home', itemUrl: OFFICIAL_SITE_URL },
        { name: 'Shop', itemUrl: `${OFFICIAL_SITE_ORIGIN}/shop` },
      ]),
      {
        '@type': 'CollectionPage',
        url: `${OFFICIAL_SITE_ORIGIN}/shop`,
        name: 'All Products — Yoginee Healthcare',
        isPartOf: { '@id': `${OFFICIAL_SITE_ORIGIN}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: allProducts.map((p, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${OFFICIAL_SITE_ORIGIN}/product/${p.slug}`,
            item: buildProductNode(p),
          })),
        },
      },
    ],
  });

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const categorySlugMap = new Map(categories.map((c) => [c.slug.toLowerCase(), c]));

  const filteredProducts = allProducts.filter((p) => {
    const cat = categoryMap.get(p.categoryId);
    const catName = cat?.name.toLowerCase() ?? '';
    const catSlug = cat?.slug.toLowerCase() ?? '';
    const normalizedParam = categoryParam.toLowerCase();

    const matchesCat =
      normalizedParam === 'all' ||
      p.categoryId === categoryParam ||
      catSlug === normalizedParam ||
      (normalizedParam === 'hair' && (catName.includes('hair') || !catName.includes('wellness'))) ||
      (normalizedParam === 'wellness' && (catName.includes('wellness') || p.name.includes('Wellness'))) ||
      (normalizedParam === 'skin' && catName.includes('skin'));

    const q = qParam.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.shortDescription.toLowerCase().includes(q);

    return matchesCat && matchesQuery;
  });

  const activeCategoryName =
    categoryParam === 'all'
      ? 'All Products'
      : categoryParam === 'hair'
        ? 'Hair Rituals'
        : categoryParam === 'wellness'
          ? 'Ayurvedic Wellness'
          : categoryMap.get(categoryParam)?.name ||
            categorySlugMap.get(categoryParam.toLowerCase())?.name ||
            'Selected Collection';

  return (
    <main className="page-shell listing-shell">
      <div className="listing-compact-header">
        <div className="listing-title-row">
          <h1>{activeCategoryName}</h1>
          <span className="listing-count-pill">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
          </span>
          {qParam.trim() && (
            <span className="listing-search-chip">
              Filtered: &ldquo;{qParam.trim()}&rdquo;{' '}
              <Link to="/shop">Clear</Link>
            </span>
          )}
        </div>
      </div>

      {isLoading || filteredProducts.length > 0 ? (
        <ProductGrid products={filteredProducts} loading={isLoading} skeletonCount={4} />
      ) : (
        <div className="empty-state">
          <h2>No matching rituals.</h2>
          <Link to="/shop" className="text-link">
            Explore the full collection
          </Link>
        </div>
      )}
    </main>
  );
};
