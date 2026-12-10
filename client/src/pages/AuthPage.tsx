import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../features/auth/AuthContext';
import { ApiClientError } from '../services/apiClient';

const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const signupFormSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type LoginValues = z.infer<typeof loginFormSchema>;
type SignupValues = z.infer<typeof signupFormSchema>;

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
  const redirectTarget = searchParams.get('redirect') || '/';

  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { login, register: registerAccount } = useAuth();
  const navigate = useNavigate();

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: '', password: '' },
  });

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setServerError(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('mode', nextMode);
    setSearchParams(nextParams, { replace: true });
  };

  const onLoginSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const user = await login(values);
      if (user.role === 'admin' && redirectTarget === '/') {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.',
      );
    }
  };

  const onSignupSubmit = async (values: SignupValues) => {
    setServerError(null);
    try {
      await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to create account. Please try again.',
      );
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between p-4 sm:p-6">
      <header className="max-w-md w-full mx-auto pt-2 sm:pt-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <BrandLogo size={24} />
          <span className="font-headline text-title-md sm:text-title-lg tracking-widest text-on-surface uppercase">
            EVENTLY
          </span>
        </Link>
        <Link
          to="/"
          className="font-body text-label-md text-on-surface-variant hover:text-on-surface"
        >
          Back to Explore
        </Link>
      </header>

      <main className="max-w-md w-full mx-auto my-8 bg-surface-container-low border border-outline-variant rounded-lg p-6 sm:p-8 flex flex-col gap-6">
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded bg-surface-container-lowest border border-outline-variant"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`py-2 rounded font-body text-label-lg transition-colors duration-state-change ${
              mode === 'login'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`py-2 rounded font-body text-label-lg transition-colors duration-state-change ${
              mode === 'signup'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Create account
          </button>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded p-3.5 border border-error bg-error-container/30 text-error text-body-sm"
          >
            {serverError}
          </div>
        )}

        {mode === 'login' ? (
          <form
            onSubmit={loginForm.handleSubmit(onLoginSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <div>
              <h1 className="font-headline text-headline-md text-on-surface">Welcome back</h1>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Sign in to book tickets and manage your reservations.
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="font-body text-label-md text-on-surface">Email address</span>
              <input
                type="email"
                autoComplete="email"
                placeholder="aarav@evently.in"
                {...loginForm.register('email')}
                className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              {loginForm.formState.errors.email && (
                <span className="text-body-sm text-error">
                  {loginForm.formState.errors.email.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-body text-label-md text-on-surface">Password</span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...loginForm.register('password')}
                  className="w-full rounded bg-surface-container-lowest border border-outline-variant pl-3.5 pr-10 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {loginForm.formState.errors.password && (
                <span className="text-body-sm text-error">
                  {loginForm.formState.errors.password.message}
                </span>
              )}
            </label>

            <button
              type="submit"
              disabled={loginForm.formState.isSubmitting}
              className="w-full py-3 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change disabled:opacity-60"
            >
              {loginForm.formState.isSubmitting ? 'Signing in...' : 'Log in'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={signupForm.handleSubmit(onSignupSubmit)}
            className="flex flex-col gap-4"
            noValidate
          >
            <div>
              <h1 className="font-headline text-headline-md text-on-surface">
                Create your account
              </h1>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Join EVENTLY to reserve seats across India.
              </p>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="font-body text-label-md text-on-surface">Full name</span>
              <input
                type="text"
                autoComplete="name"
                placeholder="Aarav Mehta"
                {...signupForm.register('name')}
                className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
              />
              {signupForm.formState.errors.name && (
                <span className="text-body-sm text-error">
                  {signupForm.formState.errors.name.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-body text-label-md text-on-surface">Email address</span>
              <input
                type="email"
                autoComplete="email"
                placeholder="aarav@evently.in"
                {...signupForm.register('email')}
                className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
              />
              {signupForm.formState.errors.email && (
                <span className="text-body-sm text-error">
                  {signupForm.formState.errors.email.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-body text-label-md text-on-surface">Password</span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  {...signupForm.register('password')}
                  className="w-full rounded bg-surface-container-lowest border border-outline-variant pl-3.5 pr-10 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {signupForm.formState.errors.password && (
                <span className="text-body-sm text-error">
                  {signupForm.formState.errors.password.message}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-body text-label-md text-on-surface">Confirm password</span>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                {...signupForm.register('confirmPassword')}
                className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
              />
              {signupForm.formState.errors.confirmPassword && (
                <span className="text-body-sm text-error">
                  {signupForm.formState.errors.confirmPassword.message}
                </span>
              )}
            </label>

            <button
              type="submit"
              disabled={signupForm.formState.isSubmitting}
              className="w-full py-3 mt-1 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change disabled:opacity-60"
            >
              {signupForm.formState.isSubmitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}
      </main>

      <footer className="max-w-md w-full mx-auto pb-4 text-center">
        <p className="font-body text-body-sm text-on-surface-variant">
          Protected by EVENTLY account verification
        </p>
      </footer>
    </div>
  );
}
