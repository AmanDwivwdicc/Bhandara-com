import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/auth-context';

/** Blocks a route until the visitor logs in, then returns them to where they were going. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 text-ink-soft">
          <Loader2 className="size-7 animate-spin text-maroon-700" aria-hidden="true" />
          <p className="text-sm font-semibold">Checking your login…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return <>{children}</>;
}
