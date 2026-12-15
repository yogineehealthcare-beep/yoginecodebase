import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAuthService } from '../../services';
import { useAuthStore } from '../../stores';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { registerCustomer, isLoading } = useAuthStore();
  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : null;
  const from = safeRedirect ?? (location.state as { from?: string } | null)?.from ?? '/account';
  const loginUrl = safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login';
  const [error, setError] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    getAuthService()
      .getGoogleStatus()
      .then((res) => {
        if (active) setGoogleConfigured(res.configured);
      })
      .catch(() => {
        if (active) setGoogleConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const phone = String(form.get('phone') ?? '').trim();
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const passwordConfirmation = String(form.get('password_confirmation') ?? '');

    if (name.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Passwords do not match. Please re-enter the same password.');
      return;
    }

    try {
      await registerCustomer({ name, email, phone, password, passwordConfirmation });
      toast.success('Account created! Welcome to Yoginee Healthcare.');
      navigate(from, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create your account. Please try again.',
      );
    }
  };

  const handleGoogleRedirect = () => {
    if (googleConfigured === false) {
      setError('Google Sign-In is not configured yet on the server. Please register with email.');
      return;
    }
    window.location.assign(`/auth/google/redirect?redirect=${encodeURIComponent(from)}`);
  };

  return (
    <main className="page-shell auth-page auth-page-register">
      <div className="mb-3">
        <Link to="/" className="text-link inline-flex items-center gap-1.5">
          <ArrowLeft size={14} /> Back to home
        </Link>
      </div>

      <span className="eyebrow">Begin your ritual</span>
      <h1>
        Create your <em>account.</em>
      </h1>

      <div className="auth-form auth-form-compact">
        <button
          type="button"
          onClick={handleGoogleRedirect}
          disabled={isLoading}
          className="w-full h-[50px] border border-[#1d1916]/25 bg-white text-[#1d1916] text-xs font-medium tracking-[0.04em] hover:border-[#1d1916] transition-colors flex items-center justify-center gap-2.5"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>
        <p className="text-[11px] text-center text-[#7f7468]">
          Already registered? Google automatically signs you into your existing account.
        </p>

        <div className="relative flex items-center py-2" role="separator" aria-label="or">
          <div className="flex-grow border-t border-[var(--line)]" />
          <span className="mx-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7f7468]">
            OR
          </span>
          <div className="flex-grow border-t border-[var(--line)]" />
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="auth-form-grid">
            <label>
              Full name
              <input
                name="name"
                type="text"
                required
                maxLength={120}
                placeholder="Your full name"
                autoComplete="name"
              />
            </label>
            <label>
              Mobile number
              <input
                name="phone"
                type="tel"
                required
                maxLength={15}
                placeholder="10-digit mobile number"
                autoComplete="tel"
              />
            </label>
            <label className="auth-field-full">
              Email address
              <input
                name="email"
                type="email"
                required
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <div className="relative">
                <input
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b6156]"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <label>
              Confirm password
              <div className="relative">
                <input
                  name="password_confirmation"
                  type={showConfirmPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass((s) => !s)}
                  aria-label="Toggle confirm password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b6156]"
                >
                  {showConfirmPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
          </div>

          {error && (
            <p role="alert" className="auth-error">
              {error}
            </p>
          )}

          <button className="primary-button w-full" type="submit" disabled={isLoading}>
            {isLoading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>
      </div>

      <p className="auth-switch">
        Already have an account?{' '}
        <Link to={loginUrl} className="text-link">
          Sign in
        </Link>
      </p>
    </main>
  );
};
