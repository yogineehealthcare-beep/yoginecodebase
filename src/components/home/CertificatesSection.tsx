import React, { useEffect, useState } from 'react';
import { Award, ExternalLink, FileText, X, ZoomIn } from 'lucide-react';
import { useCertificates, usePublicSettings } from '../../hooks';
import type { Certificate } from '../../types';

/**
 * Storefront Certificates & Achievements Showcase.
 * Strictly renders only authentic published records managed in Admin (/admin/certificates).
 * Returns null cleanly when no certificates have been published yet so no fabricated items appear.
 */
export const CertificatesSection: React.FC = () => {
  const { data: certificates = [], isLoading } = useCertificates();
  const { data: settings } = usePublicSettings();
  const [selected, setSelected] = useState<Certificate | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected]);

  if (isLoading || certificates.length === 0) {
    return null;
  }

  const cmsCerts = settings?.cmsConfig?.certificatesSection;
  const certEyebrow = cmsCerts?.eyebrow?.trim() || 'Authentic Accreditations & Honours';
  const certTitle = cmsCerts?.title?.trim() || 'Certificates & Achievements';
  const certSubtitle =
    cmsCerts?.subtitle?.trim() ||
    'Recognising our commitment to quality, traditional Ayurvedic knowledge and excellence.';

  return (
    <section
      className="certificates-section"
      id="certificates"
      aria-labelledby="certificates-heading"
    >
      <div className="certificates-header">
        <span className="eyebrow">{certEyebrow}</span>
        <h2 id="certificates-heading">{certTitle}</h2>
        <p>{certSubtitle}</p>
      </div>

      <div className="certificates-grid">
        {certificates.map((cert) => {
          const hasImage = Boolean(cert.imageUrl);
          const hasPdf = Boolean(cert.pdfUrl);

          return (
            <article className="certificate-card" key={cert.id}>
              <div
                className="certificate-media-wrap"
                role="button"
                tabIndex={0}
                aria-label={`View ${cert.title}`}
                onClick={() => setSelected(cert)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelected(cert);
                  }
                }}
              >
                {hasImage ? (
                  <img
                    src={cert.imageUrl!}
                    alt={`${cert.title} — ${cert.issuingOrganization}`}
                    loading="lazy"
                  />
                ) : hasPdf ? (
                  <div className="certificate-pdf-tile">
                    <FileText size={40} strokeWidth={1.4} />
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Official PDF Certificate
                    </span>
                  </div>
                ) : (
                  <div className="certificate-pdf-tile">
                    <Award size={40} strokeWidth={1.4} />
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Verified Recognition
                    </span>
                  </div>
                )}

                <span className="certificate-zoom-pill">
                  <ZoomIn size={13} />
                  {hasImage ? 'View Certificate' : 'Open Document'}
                </span>
              </div>

              <div className="certificate-body">
                <div className="certificate-meta">
                  <span>{cert.issuingOrganization}</span>
                  {cert.issuedDate && <span>{cert.issuedDate}</span>}
                </div>
                <h3>{cert.title}</h3>
                {cert.description && <p>{cert.description}</p>}

                <div className="certificate-actions">
                  <button
                    type="button"
                    className="certificate-action-btn"
                    onClick={() => setSelected(cert)}
                  >
                    <ZoomIn size={14} /> Enlarge Details
                  </button>
                  {hasPdf && (
                    <a
                      href={cert.pdfUrl!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="certificate-action-btn"
                    >
                      <FileText size={14} /> View PDF <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {selected && (
        <div
          className="certificate-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cert-modal-title"
          onClick={() => setSelected(null)}
        >
          <div
            className="certificate-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="certificate-modal-head">
              <div>
                <div className="certificate-meta" style={{ marginBottom: 4 }}>
                  <span>{selected.issuingOrganization}</span>
                  {selected.issuedDate && <span>{selected.issuedDate}</span>}
                </div>
                <h3
                  id="cert-modal-title"
                  style={{
                    fontFamily: "'Times New Roman', Times, serif",
                    fontSize: 'clamp(22px, 2.2vw, 30px)',
                    fontWeight: 600,
                    color: 'var(--ink)',
                    lineHeight: 1.15,
                  }}
                >
                  {selected.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close certificate preview"
                onClick={() => setSelected(null)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: '1px solid rgba(196, 165, 110, 0.5)',
                  background: '#fcfaf5',
                  cursor: 'pointer',
                  color: 'var(--ink)',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="certificate-modal-content">
              {selected.imageUrl && (
                <img
                  src={selected.imageUrl}
                  alt={selected.title}
                  className="certificate-modal-image"
                />
              )}

              {selected.pdfUrl && (
                <>
                  <iframe
                    src={selected.pdfUrl}
                    title={`${selected.title} PDF preview`}
                    className="certificate-modal-pdf"
                  />
                  <div>
                    <a
                      href={selected.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="certificate-action-btn"
                    >
                      <FileText size={15} /> Open / Download Full PDF <ExternalLink size={13} />
                    </a>
                  </div>
                </>
              )}

              {selected.description && (
                <p style={{ fontSize: 15, lineHeight: 1.65, color: '#4d463c' }}>
                  {selected.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
