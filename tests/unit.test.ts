import { describe, expect, it, vi } from 'vitest';
import {
  calcDiscountPercent,
  calculateCouponDiscount,
  formatPrice,
  lineTotal,
  paiseToRupees,
  rupeesToPaise,
} from '../src/utils/currency';
import {
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  canTransitionOrderStatus,
} from '../src/utils/orderStatus';
import { ApiAdminAuthService, ApiProductService } from '../src/services/api/apiServices';
import { HttpClientError } from '../src/services/api/httpClient';
import { resolveProductMediaItems, syncProductMediaPayload } from '../src/utils/productMedia';
import React from 'react';
import { formatAspectRatio } from '../src/utils/productCardContainerDetector';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ProductCard } from '../src/components/product/ProductCard';
import {
  buildOrganizationAndBrandNodes,
  buildProductNode,
  buildWebSiteNode,
  normalizeInstagramProfileUrl,
} from '../src/utils/seo';
import type { Product } from '../src/types';

describe('Currency & Pricing Utilities (Integer Paise)', () => {
  it('converts rupees to paise cleanly without floating point drift', () => {
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(499)).toBe(49900);
    expect(paiseToRupees(44900)).toBe(449);
  });

  it('formats Indian currency correctly', () => {
    expect(formatPrice(44900)).toBe('₹449');
    expect(formatPrice(149900)).toBe('₹1,499');
  });

  it('calculates discount percentage accurately', () => {
    expect(calcDiscountPercent(49900, 34900)).toBe(30);
    expect(calcDiscountPercent(59900, 44900)).toBe(25);
    expect(calcDiscountPercent(49900, 49900)).toBe(0);
    expect(calcDiscountPercent(34900, 49900)).toBe(0);
    expect(calcDiscountPercent(0, 10000)).toBe(0);
  });

  it('computes line totals accurately', () => {
    expect(lineTotal(44900, 3)).toBe(134700);
  });
});

describe('Coupon Discount Calculations', () => {
  it('calculates percentage coupon with max cap', () => {
    expect(calculateCouponDiscount(100000, 'percentage', 10, 20000)).toBe(10000);
    expect(calculateCouponDiscount(300000, 'percentage', 10, 20000)).toBe(20000);
  });

  it('calculates fixed coupon and never exceeds subtotal', () => {
    expect(calculateCouponDiscount(50000, 'fixed', 5000)).toBe(5000);
    expect(calculateCouponDiscount(3000, 'fixed', 5000)).toBe(3000);
  });
});

describe('Order Fulfillment Transitions & Eligibility', () => {
  it('enforces valid sequential and cancellation transitions', () => {
    expect(canTransitionOrderStatus('placed', 'confirmed')).toBe(true);
    expect(canTransitionOrderStatus('confirmed', 'packed')).toBe(true);
    expect(canTransitionOrderStatus('packed', 'shipped')).toBe(true);
    expect(canTransitionOrderStatus('shipped', 'out_for_delivery')).toBe(true);
    expect(canTransitionOrderStatus('out_for_delivery', 'delivered')).toBe(true);
    expect(canTransitionOrderStatus('delivered', 'return_requested')).toBe(true);
    expect(canTransitionOrderStatus('return_requested', 'returned')).toBe(true);
  });

  it('rejects backward or invalid transitions', () => {
    expect(canTransitionOrderStatus('delivered', 'packed')).toBe(false);
    expect(canTransitionOrderStatus('cancelled', 'confirmed')).toBe(false);
    expect(canTransitionOrderStatus('placed', 'placed')).toBe(false);
  });

  it('checks customer cancel & return eligibility', () => {
    expect(canCustomerCancelOrder('placed')).toBe(true);
    expect(canCustomerCancelOrder('packed')).toBe(true);
    expect(canCustomerCancelOrder('shipped')).toBe(false);
    expect(canCustomerRequestReturn('delivered')).toBe(true);
    expect(canCustomerRequestReturn('placed')).toBe(false);
  });
});

describe('API Mode Security (No Silent Fallback)', () => {
  it('throws HttpClientError when backend is unreachable in API mode', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5173' } });

    const apiAuth = new ApiAdminAuthService();
    await expect(apiAuth.login('admin@yoginee.com', 'admin123')).rejects.toThrow(
      /Unable to reach/i,
    );

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));
    const apiProd = new ApiProductService();
    await expect(apiProd.getAll()).rejects.toBeInstanceOf(HttpClientError);

    fetchSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('Product Multi-Media Gallery Ordering & Resolution', () => {
  it('preserves admin sort order, promotes primary thumbnail in images[], and hides disabled media', () => {
    const synced = syncProductMediaPayload([
      { id: 'v1', type: 'video', url: '/v/intro.mp4', sortOrder: 0, isEnabled: true },
      { id: 'i1', type: 'image', url: '/i/second.webp', sortOrder: 1, isEnabled: true, isPrimary: false },
      { id: 'i2', type: 'image', url: '/i/primary.webp', sortOrder: 2, isEnabled: true, isPrimary: true },
      { id: 'i3', type: 'image', url: '/i/disabled.webp', sortOrder: 3, isEnabled: false, isPrimary: false },
    ]);

    expect(synced.mediaItems.map((m) => m.id)).toEqual(['v1', 'i1', 'i2', 'i3']);
    expect(synced.images).toEqual(['/i/primary.webp', '/i/second.webp']);
    expect(synced.videoUrl).toBe('/v/intro.mp4');

    const storefrontVisible = resolveProductMediaItems(
      { mediaItems: synced.mediaItems, images: synced.images, videoUrl: synced.videoUrl },
      true,
    );
    expect(storefrontVisible.map((m) => m.id)).toEqual(['v1', 'i1', 'i2']);
  });
});

describe('Responsive Product Card Pictures', () => {
  const baseProduct: Product = {
    id: '1',
    name: 'Yoginee Bhringa Hair Oil (100 ml)',
    slug: 'yoginee-bhringa-hair-oil-100ml',
    sku: 'YH-BHRINGA-100',
    categoryId: '1',
    description: 'Oil',
    shortDescription: 'Oil',
    ingredients: 'Bhringa',
    usage: 'Apply',
    safetyInfo: 'External use',
    mrpPaise: 29900,
    pricePaise: 24900,
    stock: 100,
    lowStockThreshold: 10,
    variants: [],
    images: ['/storage/uploads/orig.jpg'],
    desktopCardImage: '/storage/products/desktop.webp',
    mobileCardImage: '/storage/products/mobile.webp',
    badge: 'bestseller',
    isFeatured: true,
    isBestSeller: true,
    status: 'published',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  it('renders dedicated desktop and mobile <picture> sources while keeping existing badge & image frame', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(ProductCard, { product: baseProduct, onAddToCart: () => {} }),
      ),
    );
    expect(html).toContain('<picture class="product-card-picture">');
    expect(html).toContain('media="(max-width: 700px)"');
    expect(html).toContain('/storage/products/mobile.webp');
    expect(html).toContain('src="/storage/products/desktop.webp"');
    expect(html).toContain('class="product-ribbon"');
    expect(html).toContain('Best Seller');
  });

  it('falls back to original product image when card-specific desktop or mobile image is absent', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(ProductCard, {
          product: { ...baseProduct, desktopCardImage: null, mobileCardImage: null },
          onAddToCart: () => {},
        }),
      ),
    );
    expect(html).toContain('/storage/uploads/orig.jpg');
    expect(formatAspectRatio(1000, 1100)).toBe('0.91:1');
  });
});

describe('Brand Entity & Schema.org Structured Data Builders', () => {
  it('builds consistent Organization/OnlineStore, Brand, WebSite, and Product JSON-LD linked by @id', () => {
    const [org, brand] = buildOrganizationAndBrandNodes();
    expect(org['@type']).toEqual(['Organization', 'OnlineStore']);
    expect(org.name).toBe('Yoginee Healthcare');
    expect(org.url).toBe('https://yogineehealthcare.com/');
    expect(org.sameAs).toEqual(['https://www.instagram.com/yoginee_bhringa_hair_oil/']);
    expect(brand['@id']).toBe('https://yogineehealthcare.com/#brand');
    expect(brand.name).toBe('Yoginee Healthcare');

    const site = buildWebSiteNode();
    expect(site['@type']).toBe('WebSite');
    expect(site.name).toBe('Yoginee Healthcare');
    expect((site.publisher as { '@id': string })['@id']).toBe('https://yogineehealthcare.com/#organization');

    expect(
      normalizeInstagramProfileUrl('https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=abc'),
    ).toBe('https://www.instagram.com/yoginee_bhringa_hair_oil/');

    const productSchema = buildProductNode({
      id: '1',
      name: 'Yoginee Bhringa Hair Oil (100 ml)',
      slug: 'yoginee-bhringa-hair-oil-100ml',
      sku: 'YH-BHRINGA-100',
      categoryId: '1',
      description: 'Ayurvedic oil',
      shortDescription: 'Ayurvedic hair oil',
      ingredients: 'Bhringa',
      usage: 'Apply',
      safetyInfo: 'External use',
      additionalDetails: 'Manufactured By: Shri Shailam Ayurvedic Pharmacy, Plot No. 111, Nippani - 591237.',
      mrpPaise: 29900,
      pricePaise: 24900,
      stock: 91,
      lowStockThreshold: 10,
      variants: [],
      images: ['/storage/uploads/orig.jpg'],
      badge: 'bestseller',
      isFeatured: true,
      isBestSeller: true,
      status: 'published',
      reviewCount: 0,
      averageRating: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    expect((productSchema.brand as { '@id': string })['@id']).toBe('https://yogineehealthcare.com/#brand');
    expect((productSchema.offers as { price: string; priceCurrency: string }).price).toBe('249.00');
    expect((productSchema.offers as { priceCurrency: string }).priceCurrency).toBe('INR');
    expect(productSchema).not.toHaveProperty('aggregateRating');
  });
});
