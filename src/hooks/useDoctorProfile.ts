import { useQuery } from '@tanstack/react-query';
import { getAdminDoctorProfileService, getDoctorProfileService } from '../services';

export function useDoctorProfile() {
  return useQuery({
    queryKey: ['doctor-profile', 'public'],
    queryFn: () => getDoctorProfileService().getPublic(),
  });
}

export function useAdminDoctorProfile() {
  return useQuery({
    queryKey: ['admin', 'doctor-profile'],
    queryFn: () => getAdminDoctorProfileService().getAdmin(),
  });
}
