import { useQuery } from '@tanstack/react-query';
import { getBannerService } from '../services';
import type { BannerPlacement } from '../types';

export function useBanners(placement?: BannerPlacement) {
  return useQuery({
    queryKey: ['banners', placement ?? 'all'],
    queryFn: () => getBannerService().getActive(placement),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}
