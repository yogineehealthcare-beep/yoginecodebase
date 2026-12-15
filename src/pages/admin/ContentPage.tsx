import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { BusinessAddressesFields } from '../../components/admin/BusinessAddressesFields';
import { Button, FileUpload, Input, Tabs, Textarea } from '../../components/ui';
import { getAdminContentService, getAdminSettingsService } from '../../services';
import type { BrandContent, PolicyPage, StorefrontCmsConfig } from '../../types';

const DEFAULT_CMS_CONFIG: StorefrontCmsConfig = {
  navigation: {
    brandText: 'Yoginee Healthcare',
    searchPlaceholder: 'Type a product name, e.g. Bhringa Oil.',
    homeLabel: 'HOME',
    allProductsLabel: 'ALL PRODUCTS',
    hairRitualsLabel: 'HAIR RITUALS',
    wellnessLabel: 'WELLNESS',
    ourStoryLabel: 'OUR STORY',
    authenticityLabel: 'AUTHENTICITY',
    contactUsLabel: 'CONTACT US',
  },
  principles: [
    { title: 'Botanical-first care', subtitle: "Inspired by nature's abundance" },
    { title: 'Rooted in Ayurveda', subtitle: 'Traditional wisdom, daily rituals' },
    { title: 'Care, without complexity', subtitle: 'Time for yourself, every day' },
  ],
  philosophy: {
    eyebrow: 'A slower kind of self-care',
    title: "Wellbeing isn't a destination. It's a daily practice.",
    body: 'At YOGINEE, we look to Ayurveda for a simple truth: care begins with connection. To nature. To our bodies. To the little rituals that make us feel like ourselves.\n\nOur healthcare and haircare collection brings this philosophy into your everyday — one thoughtful moment at a time.',
    ctaLabel: 'Find your everyday ritual',
  },
  certificatesSection: {
    eyebrow: 'Authentic Accreditations & Honours',
    title: 'Certificates & Achievements',
    subtitle: 'Recognising our commitment to quality, traditional Ayurvedic knowledge and excellence.',
  },
  reviewsSection: {
    eyebrow: 'AUTHENTIC CUSTOMER TESTIMONIALS',
    title: 'Real rituals. Genuine results.',
    subtitle: 'Unfiltered feedback from customers experiencing Yoginee Bhringa Hair Oil.',
  },
  dosageSection: {
    heading: 'DOSAGE & HOW TO USE',
    applicationTitle: 'Application',
    applicationBody: 'Apply gently to the scalp and massage.',
    recommendedTitle: 'Recommended use',
    recommendedBody: 'Apply at night and wash in the morning, as directed on the label.',
    guidanceTitle: 'Hair-care guidance',
    guidanceBody: 'Avoid regular soaps & shampoos; use herbal bath & shampoo powders instead.',
    benefitsTitle: 'KEY BENEFITS',
    benefits: [
      'Helps control hair fall',
      'Promotes healthy hair growth',
      'Reduces dandruff & scalp itching',
      'Improves texture, thickness & natural shine',
    ],
  },
  contactSection: {
    eyebrow: 'CONNECT WITH YOGINEE',
    title: 'Connect with Us',
    body: '',
    instagramHandle: '@yoginee_bhringa_hair_oil',
    instagramUrl: 'https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=ZDNlZDc0MzIxNw==',
    pharmacyEyebrow: 'PHARMACY',
    pharmacyTitle: 'M/s. Shri Shailam Ayurvedic Pharmacy',
    dispatchSchedule: '',
  },
  contactChannels: {
    youtube: { url: '', enabled: false, sortOrder: 1 },
    instagram: {
      url: 'https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=ZDNlZDc0MzIxNw==',
      enabled: true,
      sortOrder: 2,
    },
    email: { url: 'yogineehealthcare@gmail.com', enabled: true, sortOrder: 3 },
  },
  businessAddresses: {
    officeLabel: 'Office',
    officeAddress:
      'Unit 304, Third Floor, Indu Dreams Building, Kansal Hotel Road, Above Aero Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.',
    officePin: '',
    pharmacyLabel: 'Pharmacy',
    pharmacyName: 'M/s. Shri Shailam Ayurvedic Pharmacy',
    pharmacyAddress:
      'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani – 591237, Karnataka, India.',
  },
  footer: {
    brandTitle: 'SHRI SHAILAM',
    tagline: 'Ancient wisdom. Everyday wellbeing.\nShri Shailam Ayurvedic Pharmacy, India.',
    exploreHeading: 'Explore',
    helpHeading: 'Here to help',
    copyrightText: '© 2026 YOGINEE HEALTHCARE',
    closingNote: 'A little ritual. A lasting connection.',
  },
};

export const ContentPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('announcements');

  const svc = getAdminContentService();
  const { data: announcements = [] } = useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: () => svc.getAllAnnouncements(),
  });
  const { data: sections = [] } = useQuery({
    queryKey: ['content', 'homepageSections'],
    queryFn: () => svc.getHomepageSections(),
  });
  const { data: faqs = [] } = useQuery({
    queryKey: ['admin', 'faqs'],
    queryFn: () => svc.getAllFAQs(),
  });
  const { data: policies = [] } = useQuery({
    queryKey: ['admin', 'policies'],
    queryFn: () => svc.getAllPolicies(),
  });
  const { data: brand } = useQuery({
    queryKey: ['content', 'brand'],
    queryFn: () => svc.getBrandContent(),
  });
  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => getAdminSettingsService().getPublic(),
  });

  const [newAnn, setNewAnn] = useState('');
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyPage | null>(null);
  const [brandDraft, setBrandDraft] = useState<BrandContent | null>(null);
  const [cmsDraft, setCmsDraft] = useState<StorefrontCmsConfig>(DEFAULT_CMS_CONFIG);
  const [savingCms, setSavingCms] = useState(false);

  useEffect(() => {
    const saved = settings?.cmsConfig;
    if (!saved) return;
    setCmsDraft({
      ...DEFAULT_CMS_CONFIG,
      ...saved,
      navigation: { ...DEFAULT_CMS_CONFIG.navigation, ...saved.navigation },
      philosophy: { ...DEFAULT_CMS_CONFIG.philosophy, ...saved.philosophy },
      certificatesSection: {
        ...DEFAULT_CMS_CONFIG.certificatesSection,
        ...saved.certificatesSection,
      },
      reviewsSection: { ...DEFAULT_CMS_CONFIG.reviewsSection, ...saved.reviewsSection },
      dosageSection: { ...DEFAULT_CMS_CONFIG.dosageSection, ...saved.dosageSection },
      contactSection: { ...DEFAULT_CMS_CONFIG.contactSection, ...saved.contactSection },
      contactChannels: {
        youtube: {
          ...DEFAULT_CMS_CONFIG.contactChannels!.youtube!,
          ...saved.contactChannels?.youtube,
        },
        instagram: {
          ...DEFAULT_CMS_CONFIG.contactChannels!.instagram!,
          ...saved.contactChannels?.instagram,
        },
        email: {
          ...DEFAULT_CMS_CONFIG.contactChannels!.email!,
          ...saved.contactChannels?.email,
        },
      },
      businessAddresses: {
        ...DEFAULT_CMS_CONFIG.businessAddresses,
        ...saved.businessAddresses,
      },
      footer: { ...DEFAULT_CMS_CONFIG.footer, ...saved.footer },
      principles:
        saved.principles && saved.principles.length > 0
          ? saved.principles
          : DEFAULT_CMS_CONFIG.principles,
    });
  }, [settings]);

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin'] });
    await queryClient.invalidateQueries({ queryKey: ['content'] });
    await queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const moveSection = async (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= sections.length) return;
    const ids = sections.map((s) => s.id);
    const [m] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, m);
    await svc.reorderHomepageSections(ids);
    await refreshAll();
  };

  const activeBrand = brandDraft ?? brand;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Homepage &amp; Content CMS</h1>
        <p className="text-sm text-text-secondary">
          Manage announcement bars, homepage section ordering, FAQs, promotional cards, and
          website policies.
        </p>
      </div>

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'announcements', label: 'Announcement Bar', count: announcements.length },
          { id: 'addresses', label: 'Office & Pharmacy Address' },
          { id: 'storefront', label: 'Storefront Text & Layout' },
          { id: 'sections', label: 'Homepage Sections' },
          { id: 'brand', label: 'Brand Story & Pharmacy' },
          { id: 'faqs', label: 'FAQs', count: faqs.length },
          { id: 'policies', label: 'Website Policies' },
        ]}
      />

      {tab === 'addresses' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingCms(true);
            try {
              await getAdminSettingsService().update({ cmsConfig: cmsDraft });
              await refreshAll();
              toast.success('Office & Pharmacy addresses saved');
            } finally {
              setSavingCms(false);
            }
          }}
          className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4 max-w-3xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold font-sans">Office &amp; Pharmacy Addresses</h2>
            <Button type="submit" size="sm" loading={savingCms} leftIcon={<Save className="h-4 w-4" />}>
              Save Addresses
            </Button>
          </div>
          <BusinessAddressesFields
            value={cmsDraft.businessAddresses ?? {}}
            onChange={(next) => setCmsDraft({ ...cmsDraft, businessAddresses: next })}
          />
        </form>
      )}

      {tab === 'announcements' && (
        <div className="bg-white border border-border rounded-xl p-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAnn.trim()) return;
              await svc.createAnnouncement({
                text: newAnn.trim(),
                isActive: true,
                sortOrder: announcements.length + 1,
              });
              setNewAnn('');
              toast.success('Announcement added');
              await refreshAll();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <Input
              value={newAnn}
              onChange={(e) => setNewAnn(e.target.value)}
              placeholder="Add rotating announcement bar message..."
            />
            <Button type="submit" leftIcon={<Plus className="h-4 w-4" />} className="shrink-0">
              Add
            </Button>
          </form>

          <div className="divide-y divide-border">
            {announcements.map((a) => (
              <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                <input
                  type="text"
                  defaultValue={a.text}
                  onBlur={async (e) => {
                    if (e.target.value !== a.text) {
                      await svc.updateAnnouncement(a.id, { text: e.target.value });
                      toast.success('Announcement updated');
                      await refreshAll();
                    }
                  }}
                  className="flex-1 text-sm border border-transparent hover:border-border focus:border-primary rounded px-2 py-1 focus:outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await svc.updateAnnouncement(a.id, { isActive: !a.isActive });
                      await refreshAll();
                    }}
                    className="p-1.5 rounded hover:bg-gray-100 cursor-pointer"
                    title="Toggle active"
                  >
                    {a.isActive ? (
                      <Eye className="h-4 w-4 text-success" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await svc.deleteAnnouncement(a.id);
                      await refreshAll();
                    }}
                    className="p-1.5 rounded hover:bg-red-50 text-error cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'sections' && (
        <div className="bg-white border border-border rounded-xl p-5 space-y-3">
          <p className="text-xs text-text-secondary">
            Edit section titles, toggle visibility, or reorder how sections appear on the customer
            homepage.
          </p>
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="rounded-xl border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  value={sec.title}
                  onChange={async (e) => {
                    await svc.updateHomepageSection(sec.id, { title: e.target.value });
                    await refreshAll();
                  }}
                />
                <Input
                  value={sec.subtitle ?? ''}
                  placeholder="Optional subtitle"
                  onChange={async (e) => {
                    await svc.updateHomepageSection(sec.id, { subtitle: e.target.value });
                    await refreshAll();
                  }}
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void moveSection(idx, -1)}
                  disabled={idx === 0}
                  className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void moveSection(idx, 1)}
                  disabled={idx === sections.length - 1}
                  className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <Button
                  size="sm"
                  variant={sec.isVisible ? 'primary' : 'outline'}
                  onClick={async () => {
                    await svc.updateHomepageSection(sec.id, { isVisible: !sec.isVisible });
                    toast.success(sec.isVisible ? 'Section hidden' : 'Section shown');
                    await refreshAll();
                  }}
                >
                  {sec.isVisible ? 'Visible' : 'Hidden'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'brand' && activeBrand && (
        <div className="bg-white border border-border rounded-xl p-5 space-y-5">
          <h2 className="text-base font-bold font-sans">Brand Story &amp; Origin Copy</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Heading"
              value={activeBrand.aboutTitle}
              onChange={(e) => setBrandDraft({ ...activeBrand, aboutTitle: e.target.value })}
            />
            <Input
              label="Subtitle"
              value={activeBrand.aboutSubtitle || ''}
              onChange={(e) => setBrandDraft({ ...activeBrand, aboutSubtitle: e.target.value })}
            />
          </div>
          <Textarea
            label="Brand Story Copy"
            rows={4}
            value={activeBrand.aboutBody}
            onChange={(e) => setBrandDraft({ ...activeBrand, aboutBody: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border pt-4">
            <Input
              label="Pharmacy Badge Title"
              value={activeBrand.pharmacyInfo?.name || 'Shri Shailam Pharmacy'}
              onChange={(e) =>
                setBrandDraft({
                  ...activeBrand,
                  pharmacyInfo: {
                    name: e.target.value,
                    location: activeBrand.pharmacyInfo?.location || '',
                    formulation: activeBrand.pharmacyInfo?.formulation || '',
                  },
                })
              }
            />
            <Input
              label="Pharmacy Location"
              value={activeBrand.pharmacyInfo?.location || 'Nippani, Karnataka - 591237'}
              onChange={(e) =>
                setBrandDraft({
                  ...activeBrand,
                  pharmacyInfo: {
                    name: activeBrand.pharmacyInfo?.name || 'Shri Shailam Pharmacy',
                    location: e.target.value,
                    formulation: activeBrand.pharmacyInfo?.formulation || '',
                  },
                })
              }
            />
          </div>
          <Textarea
            label="Proprietary Formulation Note"
            rows={2}
            value={activeBrand.pharmacyInfo?.formulation || ''}
            onChange={(e) =>
              setBrandDraft({
                ...activeBrand,
                pharmacyInfo: {
                  name: activeBrand.pharmacyInfo?.name || 'Shri Shailam Pharmacy',
                  location: activeBrand.pharmacyInfo?.location || '',
                  formulation: e.target.value,
                },
              })
            }
          />
          <Textarea
            label="Key Highlights (One bullet per line)"
            rows={3}
            value={(activeBrand.applicatorHighlights ?? []).join('\n')}
            onChange={(e) =>
              setBrandDraft({
                ...activeBrand,
                applicatorHighlights: e.target.value.split('\n').filter((line) => line.trim() !== ''),
              })
            }
          />

          <div className="border-t border-border pt-4 space-y-4">
            <h3 className="text-sm font-bold font-sans">Homepage Promotional Cards &amp; Videos</h3>
            {(activeBrand.promoCards ?? []).map((card, i) => (
              <div key={card.id} className="p-4 rounded-xl border border-border space-y-3 bg-gray-50">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Card Title"
                    value={card.title}
                    onChange={(e) => {
                      const next = [...(activeBrand.promoCards ?? [])];
                      next[i] = { ...card, title: e.target.value };
                      setBrandDraft({ ...activeBrand, promoCards: next });
                    }}
                  />
                  <Input
                    label="Subtitle"
                    value={card.subtitle}
                    onChange={(e) => {
                      const next = [...(activeBrand.promoCards ?? [])];
                      next[i] = { ...card, subtitle: e.target.value };
                      setBrandDraft({ ...activeBrand, promoCards: next });
                    }}
                  />
                </div>
                <FileUpload
                  label="Promotional Image (Optional)"
                  multiple={false}
                  maxFiles={1}
                  urls={card.image ? [card.image] : []}
                  onChange={(urls) => {
                    const next = [...(activeBrand.promoCards ?? [])];
                    next[i] = { ...card, image: urls[0] ?? '' };
                    setBrandDraft({ ...activeBrand, promoCards: next });
                  }}
                />
                <FileUpload
                  label="Promotional Video (Optional)"
                  accept="video/*"
                  isVideo
                  multiple={false}
                  maxFiles={1}
                  urls={card.videoUrl ? [card.videoUrl] : []}
                  onChange={(urls) => {
                    const next = [...(activeBrand.promoCards ?? [])];
                    next[i] = { ...card, videoUrl: urls[0] ?? undefined };
                    setBrandDraft({ ...activeBrand, promoCards: next });
                  }}
                />
              </div>
            ))}
          </div>

          <Button
            onClick={async () => {
              await svc.updateBrandContent(activeBrand);
              toast.success('Brand & promotional content saved');
              await refreshAll();
            }}
          >
            Save Brand &amp; Promo Content
          </Button>
        </div>
      )}

      {tab === 'storefront' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingCms(true);
            try {
              const current = settings?.cmsConfig ?? {};
              await getAdminSettingsService().update({
                cmsConfig: {
                  ...current,
                  ...cmsDraft,
                },
              });
              await refreshAll();
              toast.success('Storefront text & sections saved');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Failed to save storefront copy');
            } finally {
              setSavingCms(false);
            }
          }}
          className="space-y-6"
        >
          <div className="bg-white border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold font-sans">Header &amp; Navigation Labels</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Brand Wordmark Text"
                value={cmsDraft.navigation?.brandText || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, brandText: e.target.value },
                  })
                }
              />
              <Input
                label="Search Bar Placeholder"
                value={cmsDraft.navigation?.searchPlaceholder || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, searchPlaceholder: e.target.value },
                  })
                }
              />
              <Input
                label="Home Link"
                value={cmsDraft.navigation?.homeLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, homeLabel: e.target.value },
                  })
                }
              />
              <Input
                label="All Products Link"
                value={cmsDraft.navigation?.allProductsLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, allProductsLabel: e.target.value },
                  })
                }
              />
              <Input
                label="Hair Rituals Link"
                value={cmsDraft.navigation?.hairRitualsLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, hairRitualsLabel: e.target.value },
                  })
                }
              />
              <Input
                label="Wellness Link"
                value={cmsDraft.navigation?.wellnessLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, wellnessLabel: e.target.value },
                  })
                }
              />
              <Input
                label="Our Story Link"
                value={cmsDraft.navigation?.ourStoryLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, ourStoryLabel: e.target.value },
                  })
                }
              />
              <Input
                label="Authenticity Link"
                value={cmsDraft.navigation?.authenticityLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, authenticityLabel: e.target.value },
                  })
                }
              />
              <Input
                label="Contact Link"
                value={cmsDraft.navigation?.contactUsLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    navigation: { ...cmsDraft.navigation, contactUsLabel: e.target.value },
                  })
                }
              />
            </div>
          </div>

          <div className="bg-white border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold font-sans">Three Brand Principles &amp; Philosophy</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(cmsDraft.principles ?? []).map((p, idx) => (
                <div key={idx} className="p-3 rounded-lg border border-border bg-gray-50 space-y-2">
                  <Input
                    label={`Pillar ${idx + 1} Title`}
                    value={p.title}
                    onChange={(e) => {
                      const next = [...(cmsDraft.principles ?? [])];
                      next[idx] = { ...p, title: e.target.value };
                      setCmsDraft({ ...cmsDraft, principles: next });
                    }}
                  />
                  <Input
                    label={`Pillar ${idx + 1} Subtitle`}
                    value={p.subtitle}
                    onChange={(e) => {
                      const next = [...(cmsDraft.principles ?? [])];
                      next[idx] = { ...p, subtitle: e.target.value };
                      setCmsDraft({ ...cmsDraft, principles: next });
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <Input
                label="Philosophy Eyebrow"
                value={cmsDraft.philosophy?.eyebrow || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    philosophy: { ...cmsDraft.philosophy, eyebrow: e.target.value },
                  })
                }
              />
              <Input
                label="Philosophy Heading"
                value={cmsDraft.philosophy?.title || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    philosophy: { ...cmsDraft.philosophy, title: e.target.value },
                  })
                }
              />
              <Input
                label="Philosophy CTA Label"
                value={cmsDraft.philosophy?.ctaLabel || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    philosophy: { ...cmsDraft.philosophy, ctaLabel: e.target.value },
                  })
                }
              />
            </div>
            <Textarea
              label="Philosophy Paragraphs"
              rows={3}
              value={cmsDraft.philosophy?.body || ''}
              onChange={(e) =>
                setCmsDraft({
                  ...cmsDraft,
                  philosophy: { ...cmsDraft.philosophy, body: e.target.value },
                })
              }
            />
          </div>

          <div className="bg-white border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold font-sans">Certificates &amp; Reviews Section Headers</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Certificates Eyebrow"
                value={cmsDraft.certificatesSection?.eyebrow || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    certificatesSection: {
                      ...cmsDraft.certificatesSection,
                      eyebrow: e.target.value,
                    },
                  })
                }
              />
              <Input
                label="Certificates Heading"
                value={cmsDraft.certificatesSection?.title || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    certificatesSection: {
                      ...cmsDraft.certificatesSection,
                      title: e.target.value,
                    },
                  })
                }
              />
              <Input
                label="Certificates Subtitle"
                value={cmsDraft.certificatesSection?.subtitle || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    certificatesSection: {
                      ...cmsDraft.certificatesSection,
                      subtitle: e.target.value,
                    },
                  })
                }
              />
              <Input
                label="Reviews Eyebrow"
                value={cmsDraft.reviewsSection?.eyebrow || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    reviewsSection: { ...cmsDraft.reviewsSection, eyebrow: e.target.value },
                  })
                }
              />
              <Input
                label="Reviews Heading"
                value={cmsDraft.reviewsSection?.title || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    reviewsSection: { ...cmsDraft.reviewsSection, title: e.target.value },
                  })
                }
              />
              <Input
                label="Reviews Subtitle"
                value={cmsDraft.reviewsSection?.subtitle || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    reviewsSection: { ...cmsDraft.reviewsSection, subtitle: e.target.value },
                  })
                }
              />
            </div>
          </div>

          <div className="bg-white border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold font-sans">Dosage &amp; How to Use Section</h2>
            <Input
              label="Section Heading"
              value={cmsDraft.dosageSection?.heading || ''}
              onChange={(e) =>
                setCmsDraft({
                  ...cmsDraft,
                  dosageSection: { ...cmsDraft.dosageSection, heading: e.target.value },
                })
              }
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Input
                  label="Point 1 Title"
                  value={cmsDraft.dosageSection?.applicationTitle || ''}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        applicationTitle: e.target.value,
                      },
                    })
                  }
                />
                <Textarea
                  label="Point 1 Copy"
                  rows={3}
                  value={cmsDraft.dosageSection?.applicationBody || ''}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        applicationBody: e.target.value,
                      },
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Input
                  label="Point 2 Title"
                  value={cmsDraft.dosageSection?.recommendedTitle || ''}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        recommendedTitle: e.target.value,
                      },
                    })
                  }
                />
                <Textarea
                  label="Point 2 Copy"
                  rows={3}
                  value={cmsDraft.dosageSection?.recommendedBody || ''}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        recommendedBody: e.target.value,
                      },
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Input
                  label="Point 3 Title"
                  value={cmsDraft.dosageSection?.guidanceTitle || ''}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        guidanceTitle: e.target.value,
                      },
                    })
                  }
                />
                <Textarea
                  label="Point 3 Copy"
                  rows={3}
                  value={cmsDraft.dosageSection?.guidanceBody || ''}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        guidanceBody: e.target.value,
                      },
                    })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-border pt-4">
              <Input
                label="Benefits Sub-Heading"
                value={cmsDraft.dosageSection?.benefitsTitle || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    dosageSection: { ...cmsDraft.dosageSection, benefitsTitle: e.target.value },
                  })
                }
              />
              <div className="sm:col-span-2">
                <Textarea
                  label="Concise Packaging Benefits (one per line)"
                  rows={4}
                  value={(cmsDraft.dosageSection?.benefits ?? []).join('\n')}
                  onChange={(e) =>
                    setCmsDraft({
                      ...cmsDraft,
                      dosageSection: {
                        ...cmsDraft.dosageSection,
                        benefits: e.target.value.split('\n'),
                      },
                    })
                  }
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold font-sans">Contact &amp; Footer Copy</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Contact Eyebrow"
                value={cmsDraft.contactSection?.eyebrow || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    contactSection: { ...cmsDraft.contactSection, eyebrow: e.target.value },
                  })
                }
              />
              <Input
                label="Contact Heading"
                value={cmsDraft.contactSection?.title || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    contactSection: { ...cmsDraft.contactSection, title: e.target.value },
                  })
                }
              />
              <Input
                label="Instagram Handle"
                value={cmsDraft.contactSection?.instagramHandle || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    contactSection: { ...cmsDraft.contactSection, instagramHandle: e.target.value },
                  })
                }
              />
              <Input
                label="Instagram Profile URL"
                value={cmsDraft.contactSection?.instagramUrl || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    contactSection: { ...cmsDraft.contactSection, instagramUrl: e.target.value },
                  })
                }
              />
              <Input
                label="Pharmacy Box Title"
                value={cmsDraft.contactSection?.pharmacyTitle || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    contactSection: { ...cmsDraft.contactSection, pharmacyTitle: e.target.value },
                  })
                }
              />
              <Input
                label="Dispatch Hours Note"
                value={cmsDraft.contactSection?.dispatchSchedule || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    contactSection: {
                      ...cmsDraft.contactSection,
                      dispatchSchedule: e.target.value,
                    },
                  })
                }
              />
            </div>
            <Textarea
              label="Contact Intro Copy"
              rows={2}
              value={cmsDraft.contactSection?.body || ''}
              onChange={(e) =>
                setCmsDraft({
                  ...cmsDraft,
                  contactSection: { ...cmsDraft.contactSection, body: e.target.value },
                })
              }
            />

            <div className="space-y-4 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-text-primary">Contact Icons &amp; Order</h3>
              <p className="text-xs text-text-secondary">
                Only enabled channels with a configured destination URL/email appear on the storefront.
              </p>

              {(
                [
                  { key: 'youtube', title: 'YouTube URL', placeholder: 'https://youtube.com/@...' },
                  {
                    key: 'instagram',
                    title: 'Instagram URL',
                    placeholder: 'https://www.instagram.com/...',
                  },
                  {
                    key: 'email',
                    title: 'Contact Email',
                    placeholder: 'yogineehealthcare@gmail.com',
                  },
                ] as const
              ).map((ch) => {
                const currentCh = cmsDraft.contactChannels?.[ch.key] ?? {
                  url: '',
                  enabled: false,
                  sortOrder: 1,
                };
                return (
                  <div
                    key={ch.key}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3 rounded-lg border border-border bg-gray-50"
                  >
                    <div className="sm:col-span-7">
                      <Input
                        label={ch.title}
                        placeholder={ch.placeholder}
                        value={currentCh.url}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            contactChannels: {
                              ...cmsDraft.contactChannels,
                              [ch.key]: { ...currentCh, url: e.target.value },
                            },
                          })
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Order"
                        type="number"
                        min={1}
                        max={10}
                        value={currentCh.sortOrder}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            contactChannels: {
                              ...cmsDraft.contactChannels,
                              [ch.key]: {
                                ...currentCh,
                                sortOrder: Math.max(1, Number(e.target.value) || 1),
                              },
                            },
                          })
                        }
                      />
                    </div>
                    <label className="sm:col-span-3 flex items-center gap-2 pb-2 text-sm font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentCh.enabled}
                        onChange={(e) =>
                          setCmsDraft({
                            ...cmsDraft,
                            contactChannels: {
                              ...cmsDraft.contactChannels,
                              [ch.key]: { ...currentCh, enabled: e.target.checked },
                            },
                          })
                        }
                        className="accent-primary h-4 w-4"
                      />
                      Visible Icon
                    </label>
                  </div>
                );
              })}
            </div>

            <div className="space-y-4 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-text-primary">
                Office &amp; Pharmacy Addresses
              </h3>
              <BusinessAddressesFields
                value={cmsDraft.businessAddresses ?? {}}
                onChange={(next) => setCmsDraft({ ...cmsDraft, businessAddresses: next })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-border pt-4">
              <Input
                label="Footer Brand Title"
                value={cmsDraft.footer?.brandTitle || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    footer: { ...cmsDraft.footer, brandTitle: e.target.value },
                  })
                }
              />
              <Input
                label="Footer Copyright Line"
                value={cmsDraft.footer?.copyrightText || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    footer: { ...cmsDraft.footer, copyrightText: e.target.value },
                  })
                }
              />
              <Input
                label="Footer Closing Tagline"
                value={cmsDraft.footer?.closingNote || ''}
                onChange={(e) =>
                  setCmsDraft({
                    ...cmsDraft,
                    footer: { ...cmsDraft.footer, closingNote: e.target.value },
                  })
                }
              />
            </div>
            <Textarea
              label="Footer Brand Description"
              rows={2}
              value={cmsDraft.footer?.tagline || ''}
              onChange={(e) =>
                setCmsDraft({
                  ...cmsDraft,
                  footer: { ...cmsDraft.footer, tagline: e.target.value },
                })
              }
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={savingCms} leftIcon={<Save className="h-4 w-4" />}>
              Save All Storefront Copy
            </Button>
          </div>
        </form>
      )}

      {tab === 'faqs' && (
        <div className="bg-white border border-border rounded-xl p-5 space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newFaqQ.trim() || !newFaqA.trim()) return;
              await svc.createFAQ({
                question: newFaqQ.trim(),
                answer: newFaqA.trim(),
                sortOrder: faqs.length + 1,
                isActive: true,
              });
              setNewFaqQ('');
              setNewFaqA('');
              toast.success('FAQ added');
              await refreshAll();
            }}
            className="space-y-3 p-4 rounded-xl bg-cream/40 border border-border"
          >
            <Input
              label="New Question"
              value={newFaqQ}
              onChange={(e) => setNewFaqQ(e.target.value)}
            />
            <Textarea
              label="Answer"
              rows={2}
              value={newFaqA}
              onChange={(e) => setNewFaqA(e.target.value)}
            />
            <Button type="submit" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
              Add FAQ
            </Button>
          </form>

          <div className="space-y-3">
            {faqs.map((f) => (
              <div key={f.id} className="rounded-xl border border-border p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-sm">{f.question}</p>
                  <button
                    type="button"
                    onClick={async () => {
                      await svc.deleteFAQ(f.id);
                      await refreshAll();
                    }}
                    className="p-1 text-error hover:bg-red-50 rounded cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-xs text-text-secondary">{f.answer}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'policies' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-4 space-y-2">
            {policies.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPolicy(p)}
                className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium cursor-pointer ${
                  (selectedPolicy?.slug ?? policies[0]?.slug) === p.slug
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-white hover:bg-cream'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>

          <div className="md:col-span-8 bg-white border border-border rounded-xl p-5 space-y-4">
            {(() => {
              const current = selectedPolicy ?? policies[0];
              if (!current) return null;
              return (
                <>
                  <h2 className="text-lg font-bold font-sans">{current.title}</h2>
                  <Textarea
                    rows={10}
                    value={current.content}
                    onChange={(e) =>
                      setSelectedPolicy({ ...current, content: e.target.value })
                    }
                  />
                  <Button
                    onClick={async () => {
                      await svc.updatePolicy(current.slug, { content: current.content });
                      toast.success(`${current.title} updated`);
                      await refreshAll();
                    }}
                  >
                    Save Policy
                  </Button>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
