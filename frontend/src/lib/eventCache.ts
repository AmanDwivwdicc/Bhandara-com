import type { QueryClient } from '@tanstack/react-query';
import type { PaginationMeta, SerializedEvent } from '@/types/api';

type EventPatch = Partial<Pick<SerializedEvent, 'upvoteCount' | 'hasUpvoted' | 'isOwner' | 'status'>>;

interface EventListPayload {
  items: SerializedEvent[];
  meta: PaginationMeta & { radiusKm?: number };
}

function isEventListPayload(value: unknown): value is EventListPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'items' in value &&
    Array.isArray((value as { items: unknown }).items)
  );
}

function isSingleEvent(value: unknown): value is SerializedEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    'eventName' in value &&
    !('items' in value)
  );
}

/**
 * Applies a partial update to an event inside every cached events query
 * (nearby lists, details, My Events) so cards, details and counts stay in sync.
 */
export function patchEventInCaches(
  queryClient: QueryClient,
  eventId: string,
  patch: EventPatch | ((event: SerializedEvent) => EventPatch),
): void {
  queryClient.setQueriesData({ queryKey: ['events'] }, (oldData: unknown) => {
    if (isEventListPayload(oldData)) {
      let changed = false;
      const items = oldData.items.map((event) => {
        if (event.id !== eventId) return event;
        changed = true;
        const next = typeof patch === 'function' ? patch(event) : patch;
        return { ...event, ...next };
      });
      return changed ? { ...oldData, items } : oldData;
    }
    if (isSingleEvent(oldData) && oldData.id === eventId) {
      const next = typeof patch === 'function' ? patch(oldData) : patch;
      return { ...oldData, ...next };
    }
    return oldData;
  });
}
