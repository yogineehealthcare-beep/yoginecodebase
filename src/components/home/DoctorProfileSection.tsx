import React from 'react';
import { UserCheck } from 'lucide-react';
import { useDoctorProfile } from '../../hooks';

/**
 * Centered compact Doctor Profile card positioned in the former Banner 2 slot.
 * Renders circular/rounded portrait strictly ABOVE center-aligned text:
 * 1. Photograph -> 2. Name -> 3. Qualifications -> 4. Specialization -> 5. Brief intro.
 */
export const DoctorProfileSection: React.FC = () => {
  const { data: profile, isLoading } = useDoctorProfile();

  if (isLoading || !profile || !profile.isVisible) {
    return null;
  }

  const qualifications =
    profile.qualifications?.trim().replace(/,\s*/g, ' | ') || 'B.A.M.S. | M.D. (Ayurveda)';
  const specializations = profile.specializations?.trim();
  const biography = profile.biography?.trim();
  const hasPhoto = Boolean(profile.photoUrl);

  return (
    <section
      className="doctor-section"
      id="doctor-profile"
      aria-labelledby="doctor-profile-heading"
    >
      <article className="doctor-card">
        <div className="doctor-portrait-frame">
          {hasPhoto ? (
            <img
              src={profile.photoUrl!}
              alt={`${profile.fullName} — ${qualifications}`}
              loading="lazy"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 text-[#4f6356]">
              <UserCheck size={32} strokeWidth={1.3} />
            </div>
          )}
        </div>

        <h2 className="doctor-profile-name" id="doctor-profile-heading">
          {profile.fullName}
        </h2>

        <p className="doctor-profile-qualifications">{qualifications}</p>

        {specializations && (
          <p className="doctor-specialization-line" title={specializations}>
            {specializations}
          </p>
        )}

        {biography && <p className="doctor-bio-text">{biography}</p>}
      </article>
    </section>
  );
};
