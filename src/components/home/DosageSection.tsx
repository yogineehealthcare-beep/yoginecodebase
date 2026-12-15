import React from 'react';
import { Check, Droplet, Sparkles } from 'lucide-react';
import { usePublicSettings } from '../../hooks';

const DEFAULT_BENEFITS = [
  'Helps control hair fall',
  'Promotes healthy hair growth',
  'Reduces dandruff & scalp itching',
  'Improves texture, thickness & natural shine',
];

/**
 * Compact, elevated Dosage & How to Use premium card rendered immediately before Customer Reviews.
 * Pairs label-verified application directions with concise packaging-derived benefits inside one card.
 */
export const DosageSection: React.FC = () => {
  const { data: settings } = usePublicSettings();
  const cms = settings?.cmsConfig?.dosageSection;

  const heading = cms?.heading?.trim() || 'DOSAGE & HOW TO USE';
  const points = [
    {
      title: cms?.applicationTitle?.trim() || 'Application',
      body: cms?.applicationBody?.trim() || 'Apply gently to the scalp and massage.',
    },
    {
      title: cms?.recommendedTitle?.trim() || 'Recommended use',
      body:
        cms?.recommendedBody?.trim() ||
        'Apply at night and wash in the morning, as directed on the label.',
    },
    {
      title: cms?.guidanceTitle?.trim() || 'Hair-care guidance',
      body:
        cms?.guidanceBody?.trim() ||
        'Avoid regular soaps & shampoos; use herbal bath & shampoo powders instead.',
    },
  ];
  const benefitsTitle = cms?.benefitsTitle?.trim() || 'KEY BENEFITS';
  const benefits =
    cms?.benefits && cms.benefits.filter((b) => b.trim().length > 0).length > 0
      ? cms.benefits.filter((b) => b.trim().length > 0)
      : DEFAULT_BENEFITS;

  return (
    <section
      className="dosage-section"
      id="dosage-how-to-use"
      aria-labelledby="dosage-heading"
    >
      <div className="dosage-card">
        <div className="dosage-card-banner">
          <div className="dosage-header-row">
            <span className="dosage-icon-badge" aria-hidden="true">
              <Droplet size={15} strokeWidth={1.9} />
            </span>
            <div>
              <h2 id="dosage-heading" className="dosage-heading">
                {heading}
              </h2>
              <p className="dosage-subnote">Classical Ayurvedic Scalp Ritual</p>
            </div>
          </div>
          <span className="dosage-pack-tag">From Product Label</span>
        </div>

        <div className="dosage-points-grid">
          {points.map((pt, idx) => (
            <div key={idx} className="dosage-point-item">
              <span className="dosage-step-num" aria-hidden="true">
                0{idx + 1}
              </span>
              <h3>{pt.title}</h3>
              <p>{pt.body}</p>
            </div>
          ))}
        </div>

        <div className="dosage-benefits-panel">
          <div className="dosage-benefits-title-row">
            <Sparkles size={13} aria-hidden="true" />
            <span>{benefitsTitle}</span>
          </div>
          <ul className="dosage-benefits-grid">
            {benefits.map((item, bIdx) => (
              <li key={bIdx} className="dosage-benefit-pill">
                <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
