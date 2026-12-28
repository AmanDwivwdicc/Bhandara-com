import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/auth-context';
import { api } from '@/lib/api';
import type {
  NotificationConfig,
  NotificationLocationSource,
  NotificationPreferences,
} from '@/types/api';

export const NOTIFICATION_CONFIG_KEY = ['notifications', 'config'] as const;
export const NOTIFICATION_PREFERENCES_KEY = ['notifications', 'preferences'] as const;

export interface SaveAlertLocationInput {
  lat: number;
  lng: number;
  source: NotificationLocationSource;
  label?: string;
}

export function useNotificationConfig() {
  return useQuery({
    queryKey: NOTIFICATION_CONFIG_KEY,
    queryFn: async () => (await api.get<NotificationConfig>('/notifications/config')).data,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useNotificationPreferences() {
  const { user } = useAuth();
  return useQuery({
    queryKey: NOTIFICATION_PREFERENCES_KEY,
    queryFn: async () => (await api.get<NotificationPreferences>('/notifications/preferences')).data,
    enabled: Boolean(user),
    staleTime: 15_000,
    retry: false,
  });
}

/** Saves (or clears) the private alert location and refreshes cached preferences. */
export function useSaveAlertLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (location: SaveAlertLocationInput | null) => {
      const response = await api.put<NotificationPreferences>('/notifications/preferences', {
        location,
      });
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(NOTIFICATION_PREFERENCES_KEY, data);
    },
  });
}
