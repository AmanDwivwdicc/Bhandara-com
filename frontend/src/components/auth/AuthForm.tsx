import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/auth-context';
import { ApiError, errorMessage } from '@/lib/api';
import type { PublicUser } from '@/types/api';
import type { AuthDialogMode } from '@/hooks/auth-context';

const emailField = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .max(254, 'Email is too long')
  .pipe(z.email('Please enter a valid email address'));

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
});

const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(60, 'Name must be at most 60 characters'),
    email: emailField,
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password must be at most 128 characters')
      .regex(/[a-z]/, 'Password must include a lowercase letter')
      .regex(/[A-Z]/, 'Password must include an uppercase letter')
      .regex(/[0-9]/, 'Password must include a number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

interface AuthFormProps {
  mode: AuthDialogMode;
  onSuccess: (user: PublicUser) => void;
  /** Optional prefilled email (e.g. after switching from login to register). */
  initialEmail?: string;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[13px] font-medium text-red-700">
      {message}
    </p>
  );
}

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-maroon-100/60 hover:text-maroon-800 focus-visible:outline-2 focus-visible:outline-saffron-500"
      aria-label={shown ? 'Hide password' : 'Show password'}
      aria-pressed={shown}
    >
      {shown ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
    </button>
  );
}

function LoginForm({ onSuccess, initialEmail = '' }: { onSuccess: (user: PublicUser) => void; initialEmail?: string }) {
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const uid = useId();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: initialEmail, password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await login(values);
      onSuccess(user);
    } catch (error) {
      if (error instanceof ApiError) {
        const fields = error.fieldErrors;
        if (fields.email) setError('email', { type: 'server', message: fields.email });
        if (fields.password) setError('password', { type: 'server', message: fields.password });
        if (!fields.email && !fields.password) {
          setError('root', { type: 'server', message: error.message });
        }
      } else {
        setError('root', { type: 'server', message: errorMessage(error) });
      }
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormError message={errors.root?.message} />

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-email`}>Email address</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            id={`${uid}-email`}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="pl-10"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${uid}-email-error` : undefined}
            {...register('email')}
          />
        </div>
        <FieldError id={`${uid}-email-error`} message={errors.email?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-password`}>Password</Label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            id={`${uid}-password`}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Your password"
            className="pl-10 pr-11"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? `${uid}-password-error` : undefined}
            {...register('password')}
          />
          <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />
        </div>
        <FieldError id={`${uid}-password-error`} message={errors.password?.message} />
      </div>

      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        {isSubmitting ? 'Logging in…' : 'Log in'}
      </Button>
    </form>
  );
}

function RegisterForm({
  onSuccess,
  initialEmail = '',
}: {
  onSuccess: (user: PublicUser) => void;
  initialEmail?: string;
}) {
  const { register: registerUser } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const uid = useId();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: initialEmail, password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await registerUser(values);
      onSuccess(user);
    } catch (error) {
      if (error instanceof ApiError) {
        const fields = error.fieldErrors;
        let mapped = false;
        for (const field of ['name', 'email', 'password', 'confirmPassword'] as const) {
          if (fields[field]) {
            setError(field, { type: 'server', message: fields[field] });
            mapped = true;
          }
        }
        if (!mapped) setError('root', { type: 'server', message: error.message });
      } else {
        setError('root', { type: 'server', message: errorMessage(error) });
      }
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormError message={errors.root?.message} />

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-name`}>Your name</Label>
        <div className="relative">
          <UserRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            id={`${uid}-name`}
            type="text"
            autoComplete="name"
            placeholder="e.g. Asha Verma"
            className="pl-10"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${uid}-name-error` : undefined}
            {...register('name')}
          />
        </div>
        <FieldError id={`${uid}-name-error`} message={errors.name?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-email`}>Email address</Label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            id={`${uid}-email`}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            className="pl-10"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? `${uid}-email-error` : undefined}
            {...register('email')}
          />
        </div>
        <FieldError id={`${uid}-email-error`} message={errors.email?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-password`}>Password</Label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            id={`${uid}-password`}
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            className="pl-10 pr-11"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? `${uid}-password-error` : `${uid}-password-hint`}
            {...register('password')}
          />
          <PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />
        </div>
        {errors.password ? (
          <FieldError id={`${uid}-password-error`} message={errors.password.message} />
        ) : (
          <p id={`${uid}-password-hint`} className="text-xs leading-relaxed text-ink-muted">
            Use 8+ characters with an uppercase letter, a lowercase letter and a number.
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-confirm`}>Confirm password</Label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            id={`${uid}-confirm`}
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Type your password again"
            className="pl-10"
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? `${uid}-confirm-error` : undefined}
            {...register('confirmPassword')}
          />
        </div>
        <FieldError id={`${uid}-confirm-error`} message={errors.confirmPassword?.message} />
      </div>

      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        {isSubmitting ? 'Creating account…' : 'Create my free account'}
      </Button>
      <p className="text-center text-xs leading-relaxed text-ink-muted">
        By joining you agree to share only real celebrations and photos you are allowed to post.
      </p>
    </form>
  );
}

export function AuthForm({ mode, onSuccess, initialEmail }: AuthFormProps) {
  if (mode === 'login') {
    return <LoginForm onSuccess={onSuccess} initialEmail={initialEmail} />;
  }
  return <RegisterForm onSuccess={onSuccess} initialEmail={initialEmail} />;
}
