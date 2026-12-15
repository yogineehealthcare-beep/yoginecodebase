import React from 'react';
import { Link } from 'react-router-dom';
import { usePublicSettings } from '../../hooks';
import { collectVerifiedSameAsUrls, OFFICIAL_SITE_URL } from '../../utils/seo';

/**
 * Storefront footer with Shri Shailam Ayurvedic Pharmacy branding & CMS-driven copy.
 */
export const Footer: React.FC = () => {
  const { data: settings } = usePublicSettings();
  const cmsFooter = settings?.cmsConfig?.footer;

  const brandTitle = cmsFooter?.brandTitle?.trim() || 'SHRI SHAILAM';
  const tagline =
    cmsFooter?.tagline?.trim() ||
    'Ancient wisdom. Everyday wellbeing.\nShri Shailam Ayurvedic Pharmacy, India.';
  const exploreHeading = cmsFooter?.exploreHeading?.trim() || 'Explore';
  const helpHeading = cmsFooter?.helpHeading?.trim() || 'Here to help';
  const copyrightText = cmsFooter?.copyrightText?.trim() || '© 2026 YOGINEE HEALTHCARE';
  const closingNote = cmsFooter?.closingNote?.trim() || 'A little ritual. A lasting connection.';
  const sameAsUrls = collectVerifiedSameAsUrls(settings);
  const instagramHref = sameAsUrls.find((u) => u.includes('instagram.com'));

  return (
    <footer className="site-footer">
      <div>
        <Link to="/" className="footer-brand inline-flex items-center gap-3">
          <img
            src="/assets/branding/shri-shailam-logo.png"
            alt="Shri Shailam Ayurvedic Pharmacy"
            className="w-11 h-11 object-contain rounded-full"
          />
          <span>{brandTitle}</span>
        </Link>
        <p>
          {tagline.split('\n').map((line, i) => (
            <React.Fragment key={i}>
              {i > 0 && <br />}
              {line}
            </React.Fragment>
          ))}
        </p>
        <p className="mt-2">
          Official website:{' '}
          <a href={OFFICIAL_SITE_URL} className="underline">
            https://yogineehealthcare.com/
          </a>
          {instagramHref && (
            <>
              {' '}·{' '}
              <a href={instagramHref} target="_blank" rel="noopener noreferrer" className="underline">
                Instagram
              </a>
            </>
          )}
        </p>
      </div>
      <div>
        <span className="eyebrow">{exploreHeading}</span>
        <Link to="/shop">All Products</Link>
        <Link to="/product/yoginee-bhringa-hair-oil-100ml">Yoginee Bhringa Hair Oil</Link>
        <Link to="/about">About Yoginee Healthcare</Link>
        <Link to="/#potent-botanicals">Ingredients</Link>
        <Link to="/#doctor-profile">Doctor Profile</Link>
      </div>
      <div>
        <span className="eyebrow">{helpHeading}</span>
        <Link to="/info#shipping">Shipping &amp; returns</Link>
        <Link to="/info#privacy">Privacy &amp; terms</Link>
        <Link to="/contact">Contact us</Link>
      </div>
      <div className="footer-bottom">
        {copyrightText} <span>{closingNote}</span>
      </div>
    </footer>
  );
};
