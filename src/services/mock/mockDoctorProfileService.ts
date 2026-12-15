import type { IAdminDoctorProfileService, IDoctorProfileService } from '../contracts';
import type { DoctorProfile } from '../../types';
import { getStored, setStored } from './storage';

const STORAGE_KEY = 'doctor_profile';

const SEED_DOCTOR_PROFILE: DoctorProfile = {
  id: 'doc-1',
  sectionHeading: 'Doctor Profile',
  introText: '',
  fullName: 'Dr. Amol Magadum',
  designation: 'DOCTOR',
  qualifications: 'B.A.M.S. | M.D. (Ayurveda)',
  specializations: 'Specialist in Ayurvedic healthcare & traditional holistic wellness.',
  experience: '',
  biography: 'Formulator behind Yoginee Bhringa Hair Oil at Shri Shailam Ayurvedic Pharmacy.',
  formulationRole: '',
  credentials: '',
  photoPath: '/assets/branding/dr-amol-magadum.jpg',
  photoUrl: '/assets/branding/dr-amol-magadum.jpg',
  isVisible: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

export class MockDoctorProfileService implements IDoctorProfileService, IAdminDoctorProfileService {
  async getPublic(): Promise<DoctorProfile | null> {
    const profile = getStored<DoctorProfile>(STORAGE_KEY, SEED_DOCTOR_PROFILE);
    return profile.isVisible ? profile : null;
  }

  async getAdmin(): Promise<DoctorProfile> {
    return getStored<DoctorProfile>(STORAGE_KEY, SEED_DOCTOR_PROFILE);
  }

  async update(data: Partial<DoctorProfile>): Promise<DoctorProfile> {
    const current = getStored<DoctorProfile>(STORAGE_KEY, SEED_DOCTOR_PROFILE);
    const updated: DoctorProfile = {
      ...current,
      ...data,
      photoUrl:
        data.photoPath === null || data.photoPath === ''
          ? null
          : data.photoUrl ?? data.photoPath ?? current.photoUrl,
      updatedAt: new Date().toISOString(),
    };
    setStored(STORAGE_KEY, updated);
    return updated;
  }
}
