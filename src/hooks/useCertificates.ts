import { useQuery } from '@tanstack/react-query';
import { getAdminCertificateService, getCertificateService } from '../services';

export function useCertificates() {
  return useQuery({
    queryKey: ['certificates', 'public'],
    queryFn: () => getCertificateService().getPublished(),
  });
}

export function useAdminCertificates() {
  return useQuery({
    queryKey: ['admin', 'certificates'],
    queryFn: () => getAdminCertificateService().getAll(),
  });
}
