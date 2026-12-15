import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, Save, Stethoscope, Trash2, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  FileUpload,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from '../../components/ui';
import { useAdminDoctorProfile } from '../../hooks';
import { getAdminDoctorProfileService } from '../../services';

export const DoctorProfilePage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useAdminDoctorProfile();

  const [sectionHeading, setSectionHeading] = useState('');
  const [introText, setIntroText] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('');
  const [qualifications, setQualifications] = useState('');
  const [experience, setExperience] = useState('');
  const [specializations, setSpecializations] = useState('');
  const [formulationRole, setFormulationRole] = useState('');
  const [credentials, setCredentials] = useState('');
  const [biography, setBiography] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [isVisible, setIsVisible] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setSectionHeading(profile.sectionHeading || '');
    setIntroText(profile.introText || '');
    setFullName(profile.fullName || '');
    setDesignation(profile.designation || '');
    setQualifications(profile.qualifications || '');
    setExperience(profile.experience || '');
    setSpecializations(profile.specializations || '');
    setFormulationRole(profile.formulationRole || '');
    setCredentials(profile.credentials || '');
    setBiography(profile.biography || '');
    setPhotoUrls(profile.photoUrl ? [profile.photoUrl] : []);
    setIsVisible(profile.isVisible);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Doctor full name is required.');
      return;
    }

    setSaving(true);
    try {
      await getAdminDoctorProfileService().update({
        sectionHeading: sectionHeading.trim(),
        introText: introText.trim(),
        fullName: fullName.trim(),
        designation: designation.trim(),
        qualifications: qualifications.trim(),
        experience: experience.trim(),
        specializations: specializations.trim(),
        formulationRole: formulationRole.trim(),
        credentials: credentials.trim(),
        biography: biography.trim(),
        photoPath: photoUrls[0] ?? null,
        isVisible,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'doctor-profile'] });
      await queryClient.invalidateQueries({ queryKey: ['doctor-profile'] });
      toast.success('Doctor profile saved and published');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save doctor profile');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-96 rounded-xl" />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
            <Stethoscope className="h-6 w-6 text-primary" />
            Doctor Profile Management
          </h1>
          <p className="text-sm text-text-secondary">
            Manage the Doctor&apos;s Profile section displayed immediately beneath Banner 2 on the homepage. Only entered fields are shown.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={isVisible ? 'success' : 'warning'}>
            {isVisible ? 'Visible on Storefront' : 'Hidden Draft'}
          </Badge>
          <Button
            type="button"
            variant="outline"
            leftIcon={<Eye className="h-4 w-4" />}
            onClick={() => setPreviewOpen(true)}
          >
            Preview Card
          </Button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans text-text-primary">
            Portrait Photo &amp; Storefront Visibility
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
            <div className="aspect-[3/4] max-w-[200px] w-full rounded-xl overflow-hidden border border-border bg-cream/40 flex items-center justify-center">
              {photoUrls[0] ? (
                <img
                  src={photoUrls[0]}
                  alt={fullName || 'Doctor Portrait'}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="text-center p-4 text-text-secondary text-xs space-y-2">
                  <UserCheck className="h-8 w-8 mx-auto text-gold" />
                  <p>No portrait uploaded</p>
                </div>
              )}
            </div>

            <div className="md:col-span-2 space-y-4">
              <FileUpload
                label="Upload or Replace Doctor Portrait"
                folder="doctor"
                multiple={false}
                maxFiles={1}
                urls={photoUrls}
                onChange={setPhotoUrls}
                helperText="Recommended vertical portrait (JPEG, PNG, WebP). Cropped cleanly at top center."
              />

              {photoUrls.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-error hover:bg-red-50"
                  leftIcon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setPhotoUrls([])}
                >
                  Remove Photo
                </Button>
              )}

              <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="accent-primary h-4 w-4"
                />
                Display Doctor&apos;s Profile section on customer homepage (right below Hero Product)
              </label>
            </div>
          </div>
        </div>

        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans text-text-primary">
            Identity &amp; Section Header
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Section Heading (Optional)"
              value={sectionHeading}
              onChange={(e) => setSectionHeading(e.target.value)}
              placeholder="e.g. Meet Our Ayurvedic Doctor"
            />
            <Input
              label="Doctor Full Name *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Amol Magadum"
              required
            />
            <Input
              label="Qualifications (Displayed below Name)"
              value={qualifications}
              onChange={(e) => setQualifications(e.target.value)}
              placeholder="e.g. B.A.M.S. | M.D. (Ayurveda)"
            />
            <Input
              label="Role Label / Designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g. DOCTOR"
            />
          </div>

          <Textarea
            label="Section Intro Copy (Optional)"
            rows={2}
            value={introText}
            onChange={(e) => setIntroText(e.target.value)}
            placeholder="Optional short intro shown under Section Heading..."
          />
        </div>

        <div className="bg-white border border-border rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold font-sans text-text-primary">
            Verified Details &amp; Biography (Optional — blank fields stay hidden)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Years of Experience"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              placeholder="e.g. 15+ Years in Clinical Ayurveda"
            />
            <Input
              label="Credentials / Registrations"
              value={credentials}
              onChange={(e) => setCredentials(e.target.value)}
              placeholder="Verified registration or board affiliation"
            />
          </div>

          <Textarea
            label="Specializations"
            rows={2}
            value={specializations}
            onChange={(e) => setSpecializations(e.target.value)}
            placeholder="e.g. Trichology, Ayurvedic Scalp Therapy & Herbal Formulations"
          />

          <Textarea
            label="Formulation Role"
            rows={2}
            value={formulationRole}
            onChange={(e) => setFormulationRole(e.target.value)}
            placeholder="Role in developing Yoginee Healthcare proprietary formulas"
          />

          <Textarea
            label="Detailed Biography"
            rows={4}
            value={biography}
            onChange={(e) => setBiography(e.target.value)}
            placeholder="Verified doctor background & clinical philosophy..."
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            leftIcon={<Eye className="h-4 w-4" />}
            onClick={() => setPreviewOpen(true)}
          >
            Preview Before Publishing
          </Button>
          <Button type="submit" loading={saving} leftIcon={<Save className="h-4 w-4" />}>
            Save Doctor Profile
          </Button>
        </div>
      </form>

      <Modal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Storefront Doctor Profile Preview"
        size="xl"
      >
        <div className="bg-[#f2f0eb] p-6 rounded-xl border border-[#d7d2c9] space-y-6">
          {(sectionHeading.trim() || introText.trim()) && (
            <div className="text-center max-w-xl mx-auto space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7f6d57] block">
                AYURVEDIC LEADERSHIP
              </span>
              {sectionHeading.trim() && (
                <h3
                  className="text-2xl font-bold text-[#242321]"
                  style={{ fontFamily: "'Times New Roman', Times, serif" }}
                >
                  {sectionHeading.trim()}
                </h3>
              )}
              {introText.trim() && (
                <p className="text-sm text-[#5f584d]">{introText.trim()}</p>
              )}
            </div>
          )}

          <div className="bg-[#faf7f0] border border-[#c4a56e]/50 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
            <div className="sm:col-span-4 aspect-[3/4] rounded-lg overflow-hidden bg-[#eae4d6] border border-[#c4a56e]/50 flex items-center justify-center">
              {photoUrls[0] ? (
                <img
                  src={photoUrls[0]}
                  alt={fullName}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <UserCheck className="h-10 w-10 text-[#8c7352]" />
              )}
            </div>

            <div className="sm:col-span-8 space-y-3">
              {designation.trim() && (
                <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#7c6036] bg-[#d4bd92]/25 border border-[#c4a56e]/50 px-2.5 py-1 rounded">
                  {designation.trim()}
                </span>
              )}
              <h4
                className="text-3xl font-bold text-[#242321]"
                style={{ fontFamily: "'Times New Roman', Times, serif" }}
              >
                {fullName || 'Dr. Amol Magadum'}
              </h4>
              {qualifications.trim() && (
                <p className="text-sm font-semibold text-[#6d532b] pt-2 border-t-2 border-[#d4bd92]/60 inline-block">
                  {qualifications.trim()}
                </p>
              )}
              {biography.trim() && (
                <p className="text-sm text-[#4f483e] leading-relaxed">{biography.trim()}</p>
              )}
              {(experience.trim() || specializations.trim() || formulationRole.trim() || credentials.trim()) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {experience.trim() && (
                    <div className="bg-[#f2ece0] border border-[#dfd7c6] rounded p-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7d623b] block">
                        Experience
                      </span>
                      <span className="text-xs font-medium text-[#242321]">{experience.trim()}</span>
                    </div>
                  )}
                  {specializations.trim() && (
                    <div className="bg-[#f2ece0] border border-[#dfd7c6] rounded p-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7d623b] block">
                        Specializations
                      </span>
                      <span className="text-xs text-[#242321]">{specializations.trim()}</span>
                    </div>
                  )}
                  {formulationRole.trim() && (
                    <div className="bg-[#f2ece0] border border-[#dfd7c6] rounded p-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7d623b] block">
                        Formulation Role
                      </span>
                      <span className="text-xs text-[#242321]">{formulationRole.trim()}</span>
                    </div>
                  )}
                  {credentials.trim() && (
                    <div className="bg-[#f2ece0] border border-[#dfd7c6] rounded p-2.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7d623b] block">
                        Credentials
                      </span>
                      <span className="text-xs text-[#242321]">{credentials.trim()}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
