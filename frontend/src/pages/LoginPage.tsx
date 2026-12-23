import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthForm } from '@/components/auth/AuthForm';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import { useAuth } from '@/hooks/auth-context';
import { safeNextPath } from '@/lib/navigation';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isLoading } = useAuth();
  const next = safeNextPath(searchParams.get('next'));
  const registerHref = searchParams.get('next')
    ? `/register?next=${encodeURIComponent(searchParams.get('next') as string)}`
    : '/register';

  if (!isLoading && user) {
    return <Navigate to={next} replace />;
  }

  return (
    <AuthPageShell
      eyebrow="Welcome back"
      title="Log in to Bhandara.com"
      subtitle="Log in to upvote real celebrations, report misleading updates and manage the ones you shared."
    >
      <AuthForm
        mode="login"
        onSuccess={(loggedInUser) => {
          toast.success(`Welcome back, ${loggedInUser.name.split(' ')[0]}!`);
          navigate(next, { replace: true });
        }}
      />
      <p className="mt-5 border-t border-maroon-900/8 pt-4 text-center text-sm text-ink-soft">
        New to Bhandara.com?{' '}
        <Link
          to={registerHref}
          className="font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-900"
        >
          Create a free account
        </Link>
      </p>
      <p className="mt-3 text-center text-xs text-ink-muted">
        Just browsing?{' '}
        <Link to="/explore" className="font-semibold text-maroon-700 underline underline-offset-2 hover:text-maroon-900">
          Explore without logging in
        </Link>
      </p>
    </AuthPageShell>
  );
}
