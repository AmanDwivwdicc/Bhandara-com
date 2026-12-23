import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Flag, Loader2 } from 'lucide-react';
import { z } from 'zod';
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApiError, api, errorMessage } from '@/lib/api';
import { REPORT_REASONS } from '@/lib/constants';
import type { ReportCreated } from '@/types/api';

const reportFormSchema = z.object({
  reason: z.enum(
    ['FAKE_OR_SCAM', 'MISLEADING_ACCESS', 'WRONG_LOCATION', 'ALREADY_OVER_OR_CANCELLED', 'SAFETY_CONCERN', 'OTHER'],
    { error: 'Please choose a reason for reporting' },
  ),
  details: z.string().trim().max(500, 'Details must be at most 500 characters'),
});

type ReportFormValues = z.infer<typeof reportFormSchema>;

interface ReportEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  eventName: string;
}

function ReportDialogBody({
  eventId,
  eventName,
  onClose,
}: {
  eventId: string;
  eventName: string;
  onClose: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: { reason: undefined as unknown as ReportFormValues['reason'], details: '' },
  });

  const mutation = useMutation({
    mutationFn: async (values: ReportFormValues) => {
      const response = await api.post<ReportCreated>(`/events/${eventId}/report`, {
        reason: values.reason,
        ...(values.details ? { details: values.details } : {}),
      });
      return response.data;
    },
    onSuccess: () => setSubmitted(true),
  });

  const onSubmit = handleSubmit((values) => {
    mutation.mutate(values);
  });

  if (submitted) {
    return (
      <>
        <DialogHeader>
          <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <DialogTitle>Report received</DialogTitle>
          <DialogDescription>
            Thank you for helping keep Bhandara.com trustworthy. Our team will review “{eventName}”. You can keep
            browsing while we look into it.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="pb-2" />
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </>
    );
  }

  const errorText =
    mutation.error instanceof ApiError && mutation.error.code === 'ALREADY_REPORTED'
      ? 'You have already reported this update. Our team is reviewing it.'
      : mutation.isError
        ? errorMessage(mutation.error, 'Could not send your report. Please try again.')
        : null;

  return (
    <form onSubmit={onSubmit} noValidate>
      <DialogHeader>
        <span className="mb-1 grid size-12 place-items-center rounded-2xl bg-maroon-100 text-maroon-700">
          <Flag className="size-5.5" aria-hidden="true" />
        </span>
        <DialogTitle>Report this update</DialogTitle>
        <DialogDescription>
          Reporting “{eventName}”. Reports are private and go to the moderation team. One report per person, per update.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-4 py-4">
        {errorText ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{errorText}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="report-reason">What is wrong?</Label>
          <Controller
            control={control}
            name="reason"
            render={({ field }) => (
              <Select value={field.value ?? ''} onValueChange={field.onChange}>
                <SelectTrigger id="report-reason" aria-invalid={Boolean(errors.reason)} aria-label="Reason for reporting">
                  <SelectValue placeholder="Choose a reason" />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_REASONS.map((reason) => (
                    <SelectItem key={reason.value} value={reason.value}>
                      {reason.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.reason ? (
            <p role="alert" className="text-[13px] font-medium text-red-700">
              {errors.reason.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="report-details">Anything else we should know? (optional)</Label>
          </div>
          <Textarea
            id="report-details"
            placeholder="For example: the family confirmed this event was cancelled."
            maxLength={500}
            aria-invalid={Boolean(errors.details)}
            {...register('details')}
          />
          {errors.details ? (
            <p role="alert" className="text-[13px] font-medium text-red-700">
              {errors.details.message}
            </p>
          ) : (
            <p className="text-xs text-ink-muted">Up to 500 characters. Do not include personal phone numbers.</p>
          )}
        </div>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Sending report…
            </>
          ) : (
            'Submit report'
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ReportEventDialog({ open, onOpenChange, eventId, eventName }: ReportEventDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <ReportDialogBody eventId={eventId} eventName={eventName} onClose={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
