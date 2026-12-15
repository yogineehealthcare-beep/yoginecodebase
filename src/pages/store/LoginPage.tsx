import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAuthService } from '../../services';
import { useAuthStore } from '../../stores';

const OAUTH_MESSAGES: Record<string, string> = {
  not_configured: 'Google Sign-In is not configured yet on the server. Please sign in with email and password.',
  invalid_state: 'Google Sign-In session expired or could not be verified. Please try again.',
  email_unverified: 'Your Google account email is not verified. Please verify it with Google first.',
  account_suspended: 'This customer account is currently inactive. Please contact support.',
  oauth_failed: 'We could not complete Google Sign-In. Please try again or use your password.',
};

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { loginCustomer, confirmGoogleLink, isLoading } = useAuthStore();

  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [googleConfigured, setGoogleConfigured] = useState<boolean | null>(null);
  const [pendingLinkEmail, setPendingLinkEmail] = useState<string | null>(null);
  const [linkPassword, setLinkPassword] = useState('');
  const [showLinkPass, setShowLinkPass] = useState(false);

  const rawRedirect = searchParams.get('redirect');
  const safeRedirect =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : null;
  const from = safeRedirect ?? (location.state as { from?: string } | null)?.from ?? '/account';
  const signupUrl = safeRedirect ? `/signup?redirect=${encodeURIComponent(safeRedirect)}` : '/signup';
  const oauthError = searchParams.get('oauth_error');
  const linkGoogle = searchParams.get('link_google') === '1';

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

    if (linkGoogle) {
      getAuthService()
        .getPendingGoogleLink()
        .then((res) => {
          if (active && res.pending && res.email) {
            setPendingLinkEmail(res.email);
          }
        })
        .catch(() => {
          if (active) setPendingLinkEmail(null);
        });
    }

    return () => {
      active = false;
    };
  }, [linkGoogle]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');

    if (!email || !password) {
      setError('Please enter your email address and password.');
      return;
    }

    try {
      await loginCustomer(email, password);
      toast.success('Welcome back!');
      navigate(from, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.',
      );
    }
  };

  const onConfirmGoogleLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!linkPassword) {
      setError('Please enter your existing account password to link Google Sign-In.');
      return;
    }
    try {
      const result = await confirmGoogleLink(linkPassword);
      toast.success('Google Sign-In linked to your account.');
      navigate(result.redirect || '/account', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to verify your password for account linking.',
      );
    }
  };

  const handleGoogleRedirect = () => {
    if (googleConfigured === false) {
      setError(OAUTH_MESSAGES.not_configured);
      return;
    }
    window.location.assign(`/auth/google/redirect?redirect=${encodeURIComponent(from)}`);
  };

  return (
    <main className="page-shell auth-page">
      <div className="mb-3">
        <Link to="/" className="text-link inline-flex items-center gap-1.5">
          <ArrowLeft size={14} /> Back to home
        </Link>
      </div>

      <span className="eyebrow">Welcome back</span>
      <h1>
        Sign <em>in.</em>
      </h1>

      {oauthError && (
        <p role="alert" className="auth-error mt-4">
          {OAUTH_MESSAGES[oauthError] ?? OAUTH_MESSAGES.oauth_failed}
        </p>
      )}

      {pendingLinkEmail ? (
        <form onSubmit={onConfirmGoogleLink} className="auth-form auth-form-compact" noValidate>
          <p className="text-xs leading-relaxed text-[#5c534a]">
            An account already exists for <strong>{pendingLinkEmail}</strong>. Enter your existing
            password once to link Google Sign-In securely.
          </p>
          <label>
            Existing account password
            <div className="relative">
              <input
                name="linkPassword"
                type={showLinkPass ? 'text' : 'password'}
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowLinkPass((s) => !s)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b6156]"
              >
                {showLinkPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          {error && (
            <p role="alert" className="auth-error">
              {error}
            </p>
          )}
          <button className="primary-button" type="submit" disabled={isLoading}>
            {isLoading ? 'Verifying…' : 'Verify & Link Google'}
          </button>
          <button
            type="button"
            className="text-link text-left mt-1"
            onClick={() => {
              void getAuthService().cancelGoogleLink();
              setPendingLinkEmail(null);
              navigate('/login', { replace: true });
            }}
          >
            Cancel account linking
          </button>
        </form>
      ) : (
        <>
          <form onSubmit={onSubmit} className="auth-form auth-form-compact" noValidate>
            <label>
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
                  placeholder="Enter your password"
                  autoComplete="current-password"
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

            {error && (
              <p role="alert" className="auth-error">
                {error}
              </p>
            )}

            <button className="primary-button" type="submit" disabled={isLoading}>
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>

            <div className="relative flex items-center py-2">
              <div className="flex-grow border-t border-[var(--line)]" />
              <span className="mx-3 text-[11px] uppercase tracking-[0.14em] text-[#7f7468]">
                or
              </span>
              <div className="flex-grow border-t border-[var(--line)]" />
            </div>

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
              New or returning customer? Sign in or register seamlessly with Google.
            </p>
          </form>

          <p className="auth-switch">
            New to YOGINEE?{' '}
            <Link to={signupUrl} className="text-link">
              Create an account
            </Link>
          </p>
        </>
      )}
    </main>
  );
};
