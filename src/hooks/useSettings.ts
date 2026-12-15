import { useQuery } from '@tanstack/react-query';
import { getSettingsService } from '../services';

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: () => getSettingsService().getPublic(),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export const usePublicSettings = useSettings;
