import { Info, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AuthForm } from '@/components/auth/AuthForm';
import { useAuth } from '@/hooks/auth-context';

export function AuthDialog() {
  const { authDialog, closeAuthDialog, openAuthDialog, completeAuth } = useAuth();
  const isLogin = authDialog.mode === 'login';

  return (
    <Dialog
      open={authDialog.open}
      onOpenChange={(open) => {
        if (!open) closeAuthDialog();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-xs font-bold text-saffron-800">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {isLogin ? 'Welcome back' : 'Join the community'}
          </span>
          <DialogTitle>{isLogin ? 'Log in to Bhandara.com' : 'Create your free account'}</DialogTitle>
          <DialogDescription>
            {isLogin
              ? 'Log in to upvote real celebrations, report misleading updates and manage the ones you shared.'
              : 'One account lets you upvote, report misleading updates and share celebrations you know about.'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4 pb-5 pt-2 sm:pb-6">
          {authDialog.message ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-saffron-300/70 bg-saffron-50 px-3.5 py-3 text-sm font-medium text-saffron-900">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{authDialog.message}</span>
            </div>
          ) : null}

          <AuthForm key={authDialog.mode} mode={authDialog.mode} onSuccess={completeAuth} />

          <p className="border-t border-maroon-900/8 pt-4 text-center text-sm text-ink-soft">
            {isLogin ? 'New to Bhandara.com?' : 'Already have an account?'}{' '}
            <button
              type="button"
              className="font-bold text-maroon-700 underline decoration-saffron-400 decoration-2 underline-offset-4 hover:text-maroon-900"
              onClick={() => openAuthDialog(isLogin ? 'register' : 'login', authDialog.message)}
            >
              {isLogin ? 'Create a free account' : 'Log in instead'}
            </button>
          </p>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
