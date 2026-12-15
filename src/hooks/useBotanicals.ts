import { useQuery } from '@tanstack/react-query';
import { getAdminBotanicalService, getBotanicalService } from '../services';

export function useBotanicals() {
  return useQuery({
    queryKey: ['botanicals', 'public'],
    queryFn: () => getBotanicalService().getActive(),
  });
}

export function useAdminBotanicals() {
  return useQuery({
    queryKey: ['admin', 'botanicals'],
    queryFn: () => getAdminBotanicalService().getAll(),
  });
}
