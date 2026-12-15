import React from 'react';
import { Building2, Mail, MapPin } from 'lucide-react';
import { usePublicSettings } from '../../hooks';

const InstagramIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const YoutubeIcon: React.FC<{ size?: number }> = ({ size = 21 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
    <path d="m10 15 5-3-5-3v6Z" />
  </svg>
);

export const ContactSection: React.FC = () => {
  const { data: settings } = usePublicSettings();
  const cms = settings?.cmsConfig;
  const channelsCfg = cms?.contactChannels;
  const addrCfg = cms?.businessAddresses;

  const fallbackEmail =
    settings?.contactEmail || settings?.businessEmail || 'yogineehealthcare@gmail.com';
  const fallbackInstagram =
    cms?.contactSection?.instagramUrl?.trim() ||
    settings?.instagramUrl ||
    'https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=ZDNlZDc0MzIxNw==';

  const channels = [
    {
      key: 'youtube' as const,
      label: 'YouTube',
      url: channelsCfg?.youtube?.url?.trim() || '',
      enabled: Boolean(channelsCfg?.youtube?.enabled),
      sortOrder: channelsCfg?.youtube?.sortOrder ?? 1,
      icon: <YoutubeIcon size={21} />,
      external: true,
    },
    {
      key: 'instagram' as const,
      label: 'Instagram',
      url: channelsCfg?.instagram?.url?.trim() || fallbackInstagram,
      enabled: channelsCfg?.instagram?.enabled ?? true,
      sortOrder: channelsCfg?.instagram?.sortOrder ?? 2,
      icon: <InstagramIcon size={20} />,
      external: true,
    },
    {
      key: 'email' as const,
      label: 'Email',
      url: channelsCfg?.email?.url?.trim() || fallbackEmail,
      enabled: channelsCfg?.email?.enabled ?? true,
      sortOrder: channelsCfg?.email?.sortOrder ?? 3,
      icon: <Mail size={20} />,
      external: false,
    },
  ]
    .filter((ch) => ch.enabled && ch.url.length > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const officeLabel = addrCfg?.officeLabel?.trim() || 'Office';
  const officeAddress =
    addrCfg?.officeAddress?.trim() ||
    'Unit 304, Third Floor, Indu Dreams Building, Kansal Hotel Road, Above Aero Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.';
  const officePin = addrCfg?.officePin?.trim() || '';

  const pharmacyLabel = addrCfg?.pharmacyLabel?.trim() || 'Pharmacy';
  const pharmacyName =
    addrCfg?.pharmacyName?.trim() || 'M/s. Shri Shailam Ayurvedic Pharmacy';
  const pharmacyAddress =
    addrCfg?.pharmacyAddress?.trim() ||
    'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani – 591237, Karnataka, India.';

  return (
    <section className="contact-section" id="contact" aria-labelledby="contact-heading">
      <div className="contact-compact-inner">
        <div className="contact-icons-bar">
          <span className="eyebrow" id="contact-heading">
            CONNECT WITH US
          </span>
          {channels.length > 0 && (
            <div className="contact-icons-row" role="list">
              {channels.map((ch) => {
                const href =
                  ch.key === 'email' && !ch.url.startsWith('mailto:')
                    ? `mailto:${ch.url}`
                    : ch.url;
                return (
                  <a
                    key={ch.key}
                    href={href}
                    target={ch.external ? '_blank' : undefined}
                    rel={ch.external ? 'noopener noreferrer' : undefined}
                    aria-label={ch.label}
                    title={ch.label}
                    className="contact-icon-btn"
                  >
                    {ch.icon}
                  </a>
                );
              })}
            </div>
          )}
        </div>

        <div className="contact-addresses-grid">
          <article className="contact-address-card">
            <div className="contact-address-head">
              <Building2 size={15} aria-hidden="true" />
              <strong>{officeLabel}</strong>
            </div>
            <p>
              {officeAddress}
              {officePin ? ` PIN: ${officePin}` : ''}
            </p>
          </article>

          <article className="contact-address-card">
            <div className="contact-address-head">
              <MapPin size={15} aria-hidden="true" />
              <strong>{pharmacyLabel}</strong>
            </div>
            <p className="contact-address-sub">{pharmacyName}</p>
            <p>{pharmacyAddress}</p>
          </article>
        </div>
      </div>
    </section>
  );
};
