import React from 'react';
import { Droplet, Flame, Flower2, Leaf, Sprout, Sparkles } from 'lucide-react';
import { useBotanicals, usePublicSettings } from '../../hooks';

const BOTANICAL_ICONS = [Leaf, Sprout, Flower2, Sparkles, Flame, Droplet];

function getBotanicalIcon(name: string, partUsed: string, index: number) {
  const lower = `${name} ${partUsed}`.toLowerCase();
  if (lower.includes('taila') || lower.includes('oil')) return Droplet;
  if (lower.includes('bhring')) return Leaf;
  if (lower.includes('brahmi')) return Sprout;
  if (lower.includes('amala')) return Sparkles;
  if (lower.includes('usheera') || lower.includes('mustha')) return Flame;
  return BOTANICAL_ICONS[index % BOTANICAL_ICONS.length];
}

export const PotentBotanicalsSection: React.FC = () => {
  const { data: botanicals = [], isLoading } = useBotanicals();
  const { data: settings } = usePublicSettings();

  if (isLoading || botanicals.length === 0) {
    return null;
  }

  const cms = settings?.cmsConfig?.botanicalsSection;
  const eyebrow = cms?.eyebrow?.trim() || 'AUTHENTIC PACKAGING FORMULA';
  const title = cms?.title?.trim() || 'Yoginee Bhringa Oil Composition';
  const subtitle = cms?.subtitle?.trim() || 'Composition: Each 10 ml contains';

  return (
    <section
      className="botanicals-section"
      id="potent-botanicals"
      aria-labelledby="potent-botanicals-heading"
    >
      <div className="botanicals-header">
        <span className="eyebrow">{eyebrow}</span>
        <h2 id="potent-botanicals-heading">{title}</h2>
        {subtitle && <p className="botanicals-composition-label">{subtitle}</p>}
      </div>

      <div className="botanicals-grid">
        {botanicals.map((herb, idx) => {
          const partUsed = herb.partUsed?.trim() || '';
          const quantity = herb.quantity?.trim() || '';
          const IconComponent = getBotanicalIcon(herb.name, partUsed, idx);
          const metaLine =
            partUsed && quantity ? `${partUsed} · ${quantity}` : partUsed || quantity || herb.tagline;
          const briefDescription =
            herb.description?.trim() &&
            !herb.description.includes('per 10 ml)')
              ? herb.description.trim()
              : '';

          return (
            <article key={herb.id} className="ingredient-card">
              <div className="ingredient-card-top">
                <div className="ingredient-card-head">
                  <div className="ingredient-card-icon" aria-hidden="true">
                    <IconComponent size={15} strokeWidth={1.7} />
                  </div>
                  <div className="ingredient-card-titles">
                    <h4>{herb.name}</h4>
                    <small>{herb.scientificName}</small>
                  </div>
                </div>
                {briefDescription && (
                  <p className="ingredient-card-desc">{briefDescription}</p>
                )}
              </div>
              {metaLine && <div className="ingredient-card-meta">{metaLine}</div>}
            </article>
          );
        })}
      </div>
    </section>
  );
};
