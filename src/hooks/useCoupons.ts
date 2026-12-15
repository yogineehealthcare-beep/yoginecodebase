import { useQuery } from '@tanstack/react-query';
import { getCouponService } from '../services';

export function useActiveCoupons() {
  return useQuery({
    queryKey: ['coupons', 'active'],
    queryFn: () => getCouponService().getActive(),
  });
}
