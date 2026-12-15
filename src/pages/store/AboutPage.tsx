import React from 'react';
import { Link } from 'react-router-dom';
import { Leaf, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '../../components/ui';
import { useBrandContent, usePublicSettings } from '../../hooks';
import {
  buildBreadcrumbNode,
  buildOrganizationAndBrandNodes,
  OFFICIAL_SITE_ORIGIN,
  OFFICIAL_SITE_URL,
  toAbsoluteSiteUrl,
  usePageSeo,
} from '../../utils/seo';

export const AboutPage: React.FC = () => {
  const { data: brand } = useBrandContent();
  const { data: settings } = usePublicSettings();

  usePageSeo({
    title: 'About Yoginee Healthcare & Shri Shailam Ayurvedic Pharmacy',
    description:
      'Learn about Yoginee Healthcare and Shri Shailam Ayurvedic Pharmacy, makers of Yoginee Bhringa Hair Oil crafted with traditional Ayurvedic herbs.',
    canonicalUrl: `${OFFICIAL_SITE_ORIGIN}/about`,
    ogType: 'website',
    ogImage: toAbsoluteSiteUrl('/assets/branding/shri-shailam-pharmacy-emblem.png'),
    structuredDataGraph: [
      ...buildOrganizationAndBrandNodes(settings),
      buildBreadcrumbNode([
        { name: 'Home', itemUrl: OFFICIAL_SITE_URL },
        { name: 'About', itemUrl: `${OFFICIAL_SITE_ORIGIN}/about` },
      ]),
      {
        '@type': 'AboutPage',
        url: `${OFFICIAL_SITE_ORIGIN}/about`,
        name: 'About Yoginee Healthcare',
        isPartOf: { '@id': `${OFFICIAL_SITE_ORIGIN}/#website` },
        mainEntity: { '@id': `${OFFICIAL_SITE_ORIGIN}/#organization` },
      },
    ],
  });

  return (
    <div>
      <section className="bg-gradient-to-br from-primary-dark via-primary to-[#0D3322] text-cream py-14 sm:py-20 border-b border-gold/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-4">
          <img
            src="/assets/branding/shri-shailam-pharmacy-emblem.png"
            alt="Shri Shailam Ayurvedic Pharmacy"
            className="h-20 w-20 rounded-full bg-white p-1 mx-auto shadow-lg object-contain"
          />
          <span className="block text-xs font-semibold uppercase tracking-[0.2em] text-gold-light">
            {brand?.aboutSubtitle ?? 'Yoginee Healthcare'}
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold text-white">
            {brand?.aboutTitle ?? 'Rooted in Ayurvedic Tradition. Crafted with Integrity.'}
          </h1>
          <p className="text-sm sm:text-lg text-cream/85 max-w-2xl mx-auto leading-relaxed">
            {brand?.aboutBody}
          </p>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(brand?.aboutHighlights ?? []).map((item, i) => (
            <div key={i} className="rounded-xl border border-border bg-cream/40 p-6 space-y-2.5">
              <div className="h-10 w-10 rounded-lg bg-primary text-cream flex items-center justify-center">
                {i === 0 ? (
                  <Leaf className="h-5 w-5" />
                ) : i === 1 ? (
                  <Sparkles className="h-5 w-5" />
                ) : (
                  <ShieldCheck className="h-5 w-5" />
                )}
              </div>
              <h2 className="font-sans font-bold text-lg text-text-primary">{item.title}</h2>
              <p className="text-sm text-text-secondary leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-border bg-white p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-text-primary">Explore Our Catalogue</h3>
            <p className="text-sm text-text-secondary mt-1">
              Discover daily hair care, skin care, body care, and traditional wellness blends.
            </p>
          </div>
          <Link to="/shop">
            <Button size="lg">Browse Products</Button>
          </Link>
        </div>
      </section>
    </div>
  );
};
