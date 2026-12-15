import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { ProductGrid } from '../../components/product';
import {
  AdvertisementSlider,
  CertificatesSection,
  ContactSection,
  CustomerReviewsSection,
  DoctorProfileSection,
  DosageSection,
  PotentBotanicalsSection,
} from '../../components/home';
import { useBanners, useProducts, usePublicSettings } from '../../hooks';
import {
  buildOrganizationAndBrandNodes,
  buildProductNode,
  buildWebSiteNode,
  OFFICIAL_SITE_ORIGIN,
  OFFICIAL_SITE_URL,
  toAbsoluteSiteUrl,
  usePageSeo,
} from '../../utils/seo';

/**
 * Yoginee Healthcare — Verified Storefront Homepage Order:
 * 1. Banner 1
 * 2. All Products link & Product Showcase (#collection)
 * 3. Doctor Profile (Centered compact card)
 * 4. Banner 2 (#promotions)
 * 5. Ingredients (#potent-botanicals — after Doctor Card & Banner 2)
 * 6. Product Certifications
 * 7. Dosage & How to Use (Premium card with concise benefits)
 * 8. Customer Reviews
 * 9. A Haircare Product by Shri Shailam (directly after Reviews)
 * 10. Compact Contact Icons & Business Addresses
 */
export const HomePage: React.FC = () => {
  const { data: settings } = usePublicSettings();
  const { data: heroBanners = [], isLoading: heroLoading } = useBanners('banner_1');
  const { data: promoBanners = [] } = useBanners('banner_2');
  const { data: productsRes, isLoading, isError } = useProducts({ perPage: 8 });

  const rawProducts = productsRes?.data ?? [];
  const publishedProducts = rawProducts.filter(
    (p) => !p.name.includes('[Demo Placeholder]') && p.status === 'published',
  );
  const certifiedProducts = publishedProducts.filter(
    (p) => p.certificate?.enabled && p.certificate.title?.trim() && p.certificate.number?.trim(),
  );

  const primaryProduct = publishedProducts[0];
  usePageSeo({
    title: 'Yoginee Healthcare — Official Ayurvedic Haircare & Yoginee Bhringa Hair Oil',
    description:
      'Official online store of Yoginee Healthcare. Explore Yoginee Bhringa Hair Oil by Shri Shailam Ayurvedic Pharmacy — rooted in Ayurveda and crafted for everyday haircare.',
    canonicalUrl: OFFICIAL_SITE_URL,
    ogType: 'website',
    ogImage: toAbsoluteSiteUrl(primaryProduct?.desktopCardImage || primaryProduct?.images?.[0]),
    structuredDataGraph: [
      ...buildOrganizationAndBrandNodes(settings),
      buildWebSiteNode(),
      ...(primaryProduct
        ? [
            buildProductNode(primaryProduct),
            {
              '@type': 'CollectionPage',
              '@id': `${OFFICIAL_SITE_ORIGIN}/#webpage`,
              url: OFFICIAL_SITE_URL,
              name: 'Yoginee Healthcare',
              isPartOf: { '@id': `${OFFICIAL_SITE_ORIGIN}/#website` },
              about: { '@id': `${OFFICIAL_SITE_ORIGIN}/#organization` },
              mainEntity: { '@id': `${OFFICIAL_SITE_ORIGIN}/product/${primaryProduct.slug}#product` },
            },
          ]
        : []),
    ],
  });

  return (
    <main>
      {/* ── 1. Banner 1: Hero Carousel ──────────────────────── */}
      <AdvertisementSlider banners={heroBanners} variant="hero" loading={heroLoading} />

      {/* ── 2. All Products Link & Product Showcase ────────── */}
      <div className="hero-all-products-wrap">
        <Link to="/shop" className="hero-all-products-link">
          <span>ALL PRODUCTS</span>
          <span className="hero-all-products-arrow" aria-hidden="true">
            &rarr;
          </span>
        </Link>
      </div>

      <section className="collection" id="collection">
        {isError ? (
          <p>
            Our product couldn&apos;t load. <Link to="/shop">Try opening the shop again.</Link>
          </p>
        ) : isLoading || publishedProducts.length > 0 ? (
          <ProductGrid
            products={publishedProducts.slice(0, 8)}
            loading={isLoading}
            skeletonCount={Math.max(1, Math.min(2, publishedProducts.length || 1))}
            gridClassName="homepage-product-grid"
          />
        ) : (
          <p>Our formulation is on its way. Please visit again soon.</p>
        )}
      </section>

      {/* ── 3. Doctor Profile (Centered Compact Card) ──────── */}
      <DoctorProfileSection />

      {/* ── 4. Banner 2 (Restored Original Mid-Page Slider) ─── */}
      {promoBanners.length > 0 && (
        <AdvertisementSlider banners={promoBanners} variant="promo" />
      )}

      {/* ── 5. Ingredients (After Doctor Card & Banner 2) ──── */}
      <PotentBotanicalsSection />

      {/* ── 6. Product Certifications ──────────────────────── */}
      <CertificatesSection />

      {certifiedProducts.length > 0 && (
        <section
          className="home-certifications-section"
          aria-labelledby="products-certifications-heading"
        >
          <div className="home-certifications-inner">
            <span id="products-certifications-heading" className="home-certifications-eyebrow">
              PRODUCTS CERTIFICATIONS
            </span>
            <div className="home-certifications-list">
              {certifiedProducts.map((p) => (
                <div className="home-certifications-pill" key={p.id}>
                  <ShieldCheck size={14} className="home-certifications-icon" aria-hidden="true" />
                  <span className="home-certifications-product">{p.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="home-certifications-title">{p.certificate!.title}</span>
                  <span className="home-certifications-code">{p.certificate!.number}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── 7. Dosage & How to Use (Premium Card + Benefits) ─── */}
      <DosageSection />

      {/* ── 8. Customer Reviews ──────────────────────────────── */}
      <CustomerReviewsSection />

      {/* ── 9. Manufacturer Attribution Directly After Reviews ─ */}
      <section
        className="shri-shailam-attribution-section"
        aria-label="Manufacturer attribution"
      >
        <div className="shri-shailam-attribution-row">
          <img
            src="/assets/branding/yoginee-english-logo.png"
            alt="Yoginee"
            className="shri-shailam-yoginee-logo"
          />
          <span>A Haircare Product by Shri Shailam</span>
        </div>
      </section>

      {/* ── 10. Compact Contact Icons & Business Addresses ───── */}
      <ContactSection />
    </main>
  );
};
