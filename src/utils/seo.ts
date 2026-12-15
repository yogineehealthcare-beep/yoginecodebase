import { useEffect } from 'react';
import type { Product, SiteSettings } from '../types';

export const OFFICIAL_SITE_ORIGIN = 'https://yogineehealthcare.com';
export const OFFICIAL_SITE_URL = 'https://yogineehealthcare.com/';
export const OFFICIAL_SITE_NAME = 'Yoginee Healthcare';
export const DEFAULT_ORG_LOGO_PATH = '/assets/branding/shri-shailam-logo.png';
export const DEFAULT_BRAND_LOGO_PATH = '/assets/branding/yoginee-english-logo.png';
export const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/yoginee_bhringa_hair_oil/';

export function toAbsoluteSiteUrl(pathOrUrl?: string | null): string {
  const raw = (pathOrUrl ?? '').trim();
  if (!raw) return `${OFFICIAL_SITE_ORIGIN}${DEFAULT_ORG_LOGO_PATH}`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${OFFICIAL_SITE_ORIGIN}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

export function normalizeInstagramProfileUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return DEFAULT_INSTAGRAM_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('instagram.com')) {
      const cleanPath = parsed.pathname.replace(/\/+$/, '');
      if (cleanPath && cleanPath !== '/') {
        return `https://www.instagram.com${cleanPath}/`;
      }
    }
    return trimmed;
  } catch {
    return DEFAULT_INSTAGRAM_URL;
  }
}

export function collectVerifiedSameAsUrls(settings?: SiteSettings): string[] {
  const urls: string[] = [];
  const ch = settings?.cmsConfig?.contactChannels;

  const rawIg =
    ch?.instagram?.enabled === false
      ? ''
      : ch?.instagram?.url?.trim() ||
        settings?.cmsConfig?.contactSection?.instagramUrl?.trim() ||
        settings?.instagramUrl?.trim() ||
        DEFAULT_INSTAGRAM_URL;

  if (rawIg) {
    urls.push(normalizeInstagramProfileUrl(rawIg));
  }

  if (ch?.youtube?.enabled && ch.youtube.url?.trim()) {
    urls.push(ch.youtube.url.trim());
  }

  return Array.from(new Set(urls));
}

export function buildOrganizationAndBrandNodes(settings?: SiteSettings): Record<string, unknown>[] {
  const businessName = settings?.businessName?.trim() || OFFICIAL_SITE_NAME;
  const email = settings?.businessEmail?.trim() || settings?.contactEmail?.trim() || 'yogineehealthcare@gmail.com';
  const phone = settings?.businessPhone?.trim() || '+91 92701 45446';
  const logoUrl = toAbsoluteSiteUrl(settings?.logoUrl?.trim() || DEFAULT_ORG_LOGO_PATH);
  const brandLogoUrl = toAbsoluteSiteUrl(DEFAULT_BRAND_LOGO_PATH);
  const sameAs = collectVerifiedSameAsUrls(settings);

  const addrCfg = settings?.cmsConfig?.businessAddresses;
  const officeStreet =
    addrCfg?.officeAddress?.trim() ||
    'Unit 304, Third Floor, Indu Dreams Building, Castle Hotel Road, Above Arrow Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.';
  const pharmacyStreet =
    addrCfg?.pharmacyAddress?.trim() ||
    'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani - 591237, Karnataka, India.';

  const org: Record<string, unknown> = {
    '@type': ['Organization', 'OnlineStore'],
    '@id': `${OFFICIAL_SITE_ORIGIN}/#organization`,
    name: businessName,
    alternateName: 'Yoginee',
    url: OFFICIAL_SITE_URL,
    logo: {
      '@type': 'ImageObject',
      url: logoUrl,
      ...(logoUrl.endsWith('shri-shailam-logo.png') ? { width: 512, height: 512 } : {}),
    },
    image: brandLogoUrl,
    email,
    telephone: phone,
    address: [
      {
        '@type': 'PostalAddress',
        name: `${businessName} Office`,
        streetAddress: officeStreet,
        addressLocality: 'Kolhapur',
        addressRegion: 'Maharashtra',
        addressCountry: 'IN',
      },
      {
        '@type': 'PostalAddress',
        name: addrCfg?.pharmacyName?.trim() || 'M/s. Shri Shailam Ayurvedic Pharmacy',
        streetAddress: pharmacyStreet,
        addressLocality: 'Nippani',
        postalCode: '591237',
        addressRegion: 'Karnataka',
        addressCountry: 'IN',
      },
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email,
      telephone: phone,
      areaServed: 'IN',
      availableLanguage: ['en', 'hi', 'mr'],
    },
    brand: { '@id': `${OFFICIAL_SITE_ORIGIN}/#brand` },
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const brand: Record<string, unknown> = {
    '@type': 'Brand',
    '@id': `${OFFICIAL_SITE_ORIGIN}/#brand`,
    name: businessName,
    alternateName: 'Yoginee',
    url: OFFICIAL_SITE_URL,
    logo: brandLogoUrl,
  };

  return [org, brand];
}

export function buildWebSiteNode(): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': `${OFFICIAL_SITE_ORIGIN}/#website`,
    name: OFFICIAL_SITE_NAME,
    alternateName: 'Yoginee',
    url: OFFICIAL_SITE_URL,
    publisher: { '@id': `${OFFICIAL_SITE_ORIGIN}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${OFFICIAL_SITE_ORIGIN}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbNode(
  items: Array<{ name: string; itemUrl: string }>,
): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.name,
      item: entry.itemUrl,
    })),
  };
}

export function buildProductNode(
  product: Product,
  options?: {
    canonicalUrl?: string;
    pricePaise?: number;
    sku?: string;
    stock?: number;
  },
): Record<string, unknown> {
  const canonicalUrl = options?.canonicalUrl ?? `${OFFICIAL_SITE_ORIGIN}/product/${product.slug}`;
  const pricePaise = options?.pricePaise ?? product.pricePaise;
  const stock = options?.stock ?? product.stock;
  const sku = options?.sku?.trim() || product.sku;

  const images = Array.from(
    new Set(
      [...(product.images ?? []), product.desktopCardImage ?? '']
        .filter((u) => Boolean(u && u.trim()))
        .map((u) => toAbsoluteSiteUrl(u)),
    ),
  );

  const node: Record<string, unknown> = {
    '@type': 'Product',
    '@id': `${canonicalUrl}#product`,
    name: product.name,
    description: (product.shortDescription || product.description || '').trim(),
    sku,
    url: canonicalUrl,
    image: images.length > 0 ? images : [toAbsoluteSiteUrl(DEFAULT_ORG_LOGO_PATH)],
    brand: {
      '@type': 'Brand',
      '@id': `${OFFICIAL_SITE_ORIGIN}/#brand`,
      name: OFFICIAL_SITE_NAME,
    },
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: 'INR',
      price: (Math.max(0, pricePaise) / 100).toFixed(2),
      availability:
        stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': `${OFFICIAL_SITE_ORIGIN}/#organization` },
    },
  };

  if (product.additionalDetails?.toLowerCase().includes('shri shailam')) {
    node.manufacturer = {
      '@type': 'Organization',
      name: 'Shri Shailam Ayurvedic Pharmacy',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd.',
        addressLocality: 'Nippani',
        postalCode: '591237',
        addressRegion: 'Karnataka',
        addressCountry: 'IN',
      },
    };
  }

  // Only emit aggregateRating when verified approved reviews exist
  if ((product.reviewCount ?? 0) > 0 && (product.averageRating ?? 0) > 0) {
    node.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.averageRating!.toFixed(1)),
      reviewCount: product.reviewCount,
    };
  }

  return node;
}

export interface PageSeoInput {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: 'website' | 'product' | 'article';
  ogImage?: string;
  structuredDataGraph?: Record<string, unknown>[];
  productMeta?: {
    priceAmount: string;
    priceCurrency: string;
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function removeMeta(attr: 'name' | 'property', key: string): void {
  if (typeof document === 'undefined') return;
  document.head.querySelectorAll(`meta[${attr}="${key}"]`).forEach((n) => n.remove());
}

export function applyPageSeo(input: PageSeoInput): void {
  if (typeof document === 'undefined') return;

  document.title = input.title;
  upsertMeta('name', 'description', input.description);

  // Deduplicate and update canonical link
  const existingCanonicals = Array.from(document.head.querySelectorAll('link[rel="canonical"]'));
  existingCanonicals.slice(1).forEach((el) => el.remove());
  let canonicalEl = existingCanonicals[0] as HTMLLinkElement | undefined;
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.rel = 'canonical';
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.href = input.canonicalUrl;

  const ogImage = toAbsoluteSiteUrl(input.ogImage || DEFAULT_ORG_LOGO_PATH);
  upsertMeta('property', 'og:locale', 'en_IN');
  upsertMeta('property', 'og:site_name', OFFICIAL_SITE_NAME);
  upsertMeta('property', 'og:type', input.ogType ?? 'website');
  upsertMeta('property', 'og:title', input.title);
  upsertMeta('property', 'og:description', input.description);
  upsertMeta('property', 'og:url', input.canonicalUrl);
  upsertMeta('property', 'og:image', ogImage);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', input.title);
  upsertMeta('name', 'twitter:description', input.description);
  upsertMeta('name', 'twitter:image', ogImage);

  if (input.productMeta) {
    upsertMeta('property', 'product:price:amount', input.productMeta.priceAmount);
    upsertMeta('property', 'product:price:currency', input.productMeta.priceCurrency);
  } else {
    removeMeta('property', 'product:price:amount');
    removeMeta('property', 'product:price:currency');
  }

  if (input.structuredDataGraph && input.structuredDataGraph.length > 0) {
    let script = document.getElementById('yh-structured-data') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = 'yh-structured-data';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': input.structuredDataGraph,
    });
  }
}

export function usePageSeo(input: PageSeoInput): void {
  const serialized = JSON.stringify(input);
  useEffect(() => {
    applyPageSeo(JSON.parse(serialized) as PageSeoInput);
  }, [serialized]);
}

