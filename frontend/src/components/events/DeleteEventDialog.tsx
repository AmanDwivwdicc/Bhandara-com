import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError, api, errorMessage } from '@/lib/api';

interface DeleteEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  eventName: string;
  onDeleted: () => void;
}

export function DeleteEventDialog({ open, onOpenChange, eventId, eventName, onDeleted }: DeleteEventDialogProps) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await api.delete<{ id: string; status: 'REMOVED' }>(`/events/${eventId}`);
      return response.data;
    },
    onSuccess: () => {
      toast.success('Update removed. It is no longer visible to the community.');
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      onDeleted();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'EVENT_NOT_FOUND') {
        void queryClient.invalidateQueries({ queryKey: ['events'] });
        void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
        onOpenChange(false);
        onDeleted();
        return;
      }
      toast.error(errorMessage(error, 'Could not remove this update. Please try again.'));
    },
  });

  return (
    <Dialog open={open} onOpenChange={(next) => (mutation.isPending ? undefined : onOpenChange(next))}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-red-100 text-red-700">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </span>
          <DialogTitle>Remove this update?</DialogTitle>
          <DialogDescription>
            “{eventName}” will be removed from Explore and from public view immediately. Your account stays intact,
            but karma earned from upvotes on this update is reversed, and guests will no longer be able to find this
            celebration.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="pb-3" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Keep it
          </Button>
          <Button variant="destructive" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Removing…
              </>
            ) : (
              <>
                <Trash2 className="size-4" aria-hidden="true" /> Yes, remove it
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
