import { Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { InvitationCard } from '@/types/api';

interface InvitationDownloadButtonProps {
  card: InvitationCard | null | undefined;
  variant?: 'compact' | 'full';
  className?: string;
}

/**
 * Only rendered when an invitation card was actually uploaded.
 * The API provides a forced-download URL (Cloudinary fl_attachment) and a filename.
 */
export function InvitationDownloadButton({ card, variant = 'compact', className }: InvitationDownloadButtonProps) {
  if (!card) return null;

  return (
    <a
      href={card.downloadUrl}
      download={card.fileName ?? 'invitation-card'}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      aria-label="Download invitation card"
      title={card.fileName ? `Download ${card.fileName}` : 'Download invitation card'}
      className={cn(
        'relative z-10 inline-flex shrink-0 items-center justify-center gap-2 rounded-full border font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron-500',
        variant === 'compact'
          ? 'h-9 border-saffron-400/70 bg-saffron-50 px-3 text-[13px] text-saffron-900 hover:border-saffron-500 hover:bg-saffron-100'
          : 'h-12 border-maroon-700 bg-maroon-700 px-5 text-base text-cream-50 shadow-[0_8px_20px_-8px_rgb(122_30_43/0.65)] hover:bg-maroon-800',
        className,
      )}
    >
      <Download className={variant === 'compact' ? 'size-4' : 'size-5'} aria-hidden="true" />
      {variant === 'compact' ? 'Invitation' : 'Download invitation card'}
    </a>
  );
}
