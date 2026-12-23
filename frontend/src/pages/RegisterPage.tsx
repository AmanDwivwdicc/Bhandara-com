import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthForm } from '@/components/auth/AuthForm';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import { useAuth } from '@/hooks/auth-context';
import { safeNextPath } from '@/lib/navigation';

export function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isLoading } = useAuth();
  const next = safeNextPath(searchParams.get('next'));
  const loginHref = searchParams.get('next')
    ? `/login?next=${encodeURIComponent(searchParams.get('next') as string)}`
    : '/login';

  if (!isLoading && user) {
    return <Navigate to={next} replace />;
  }

  return (
    <AuthPageShell
      eyebrow="Join the community"
      title="Create your free account"
      subtitle="One account lets you upvote real celebrations, report misleading updates and share celebrations you know about."
    >
      <AuthForm
        mode="register"
        onSuccess={(newUser) => {
          toast.success(`Welcome to Bhandara.com, ${newUser.name.split(' ')[0]}!`);
          navigate(next, { replace: true });
        }}
      />
      <p className="mt-5 border-t border-maroon-900/8 pt-4 text-center text-sm text-ink-soft">
        Already have an account?{' '}
        <Link
          to={loginHref}
          className="font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-900"
        >
          Log in instead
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
