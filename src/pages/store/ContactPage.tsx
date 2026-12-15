import React from 'react';
import { ContactSection } from '../../components/home';
import { usePublicSettings } from '../../hooks';
import {
  buildBreadcrumbNode,
  buildOrganizationAndBrandNodes,
  OFFICIAL_SITE_ORIGIN,
  OFFICIAL_SITE_URL,
  usePageSeo,
} from '../../utils/seo';

export const ContactPage: React.FC = () => {
  const { data: settings } = usePublicSettings();

  usePageSeo({
    title: 'Contact Yoginee Healthcare — Kolhapur Office & Nippani Pharmacy',
    description:
      'Contact Yoginee Healthcare at our Kolhapur office or Shri Shailam Ayurvedic Pharmacy in Nippani, and connect via our official social channels.',
    canonicalUrl: `${OFFICIAL_SITE_ORIGIN}/contact`,
    ogType: 'website',
    structuredDataGraph: [
      ...buildOrganizationAndBrandNodes(settings),
      buildBreadcrumbNode([
        { name: 'Home', itemUrl: OFFICIAL_SITE_URL },
        { name: 'Contact Us', itemUrl: `${OFFICIAL_SITE_ORIGIN}/contact` },
      ]),
      {
        '@type': 'ContactPage',
        url: `${OFFICIAL_SITE_ORIGIN}/contact`,
        name: 'Contact Yoginee Healthcare',
        isPartOf: { '@id': `${OFFICIAL_SITE_ORIGIN}/#website` },
        mainEntity: { '@id': `${OFFICIAL_SITE_ORIGIN}/#organization` },
      },
    ],
  });

  return (
    <main className="page-shell">
      <div className="mb-6">
        <span className="eyebrow">Yoginee Healthcare</span>
        <h1>Contact &amp; Addresses</h1>
      </div>
      <ContactSection />
    </main>
  );
};
