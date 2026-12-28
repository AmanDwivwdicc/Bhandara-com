import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/auth-context';
import { api } from '@/lib/api';
import type { MyKarma } from '@/types/api';

export const MY_KARMA_QUERY_KEY = ['leaderboard', 'me'] as const;

/** The signed-in user's karma, rank and badge progress. Server-calculated only. */
export function useMyKarma() {
  const { user } = useAuth();
  return useQuery({
    queryKey: MY_KARMA_QUERY_KEY,
    queryFn: async () => (await api.get<MyKarma>('/leaderboard/me')).data,
    enabled: Boolean(user),
    staleTime: 30_000,
    retry: false,
  });
}
