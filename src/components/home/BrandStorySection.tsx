import React from 'react';
import { Award, CheckCircle } from 'lucide-react';
import { useBrandContent } from '../../hooks';

export const BrandStorySection: React.FC = () => {
  const { data: brandContent } = useBrandContent();

  const title = brandContent?.aboutTitle || 'The Art of Everyday Ayurveda';
  const subtitle =
    brandContent?.aboutSubtitle || 'Crafted with purity at Shri Shailam Ayurvedic Pharmacy, Nippani';
  const body =
    brandContent?.aboutBody ||
    'Rooted in classical Ayurvedic principles and formulated under the guidance of Dr. Amol Magadum, Yoginee Healthcare bridges timeless botanical wisdom with modern daily rituals. Our signature Yoginee Bhringa Hair Oil (100 ml) features an innovative 5-prong comb applicator cap designed to deliver nourishing herbal extracts directly to hair follicles without grease or fuss.';

  const applicatorHighlights = brandContent?.applicatorHighlights || [
    '5-Prong Comb Cap for root-deep scalp delivery',
    'Lightweight non-sticky daily ritual formulation',
    'Artisanal small-batch compounding in Nippani',
  ];

  const pharmacyName = brandContent?.pharmacyInfo?.name || 'Shri Shailam Pharmacy';
  const pharmacyLocation = brandContent?.pharmacyInfo?.location || 'Nippani, Karnataka - 591237';
  const pharmacyFormulation =
    brandContent?.pharmacyInfo?.formulation ||
    'Formulated under the supervision of Dr. Amol Magadum. Manufactured strictly in accordance with traditional Ayurvedic texts at Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani.';

  return (
    <section className="brand-story-section" id="brand-story">
      <div className="brand-story-grid">
        <div className="brand-story-media">
          <img
            src="/assets/products/yoginee-bhringa-hair-oil-botanical.webp"
            alt="Yoginee Bhringa Hair Oil with fresh botanical herbs and mortar"
            loading="lazy"
          />
          <div className="brand-story-badge">
            <span className="eyebrow" style={{ color: 'var(--gold)' }}>AUTHENTIC AYURVEDA</span>
            <strong>{pharmacyName}</strong>
            <small style={{ color: '#c5c0b5', display: 'block', marginTop: '2px' }}>
              {pharmacyLocation}
            </small>
          </div>
        </div>

        <div className="brand-story-content">
          <span className="eyebrow" style={{ color: '#7f6d57', marginBottom: '14px' }}>
            ORIGIN &amp; CRAFTSMANSHIP
          </span>
          <h2>
            {title.split('. ').map((part, pIdx) => (
              <React.Fragment key={pIdx}>
                {pIdx > 0 && <br />}
                {part}
              </React.Fragment>
            ))}
          </h2>
          <p style={{ fontWeight: 500, color: '#3d3831', marginBottom: '14px' }}>{subtitle}</p>
          <p>{body}</p>

          <div style={{ display: 'grid', gap: '10px', marginTop: '24px' }}>
            {applicatorHighlights.map((hl, hlIdx) => (
              <div key={hlIdx} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px' }}>
                <CheckCircle size={18} color="#8c7352" />
                <span>{hl}</span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: '28px',
              padding: '16px 20px',
              background: '#eae5dc',
              borderLeft: '3px solid var(--gold)',
              fontSize: '14px',
              color: '#554f46',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--ink)', marginBottom: '4px' }}>
              <Award size={16} color="#8c7352" />
              <span>Ayurvedic Proprietary Medicine</span>
            </div>
            {pharmacyFormulation}
          </div>
        </div>
      </div>
    </section>
  );
};
