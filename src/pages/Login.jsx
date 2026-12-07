import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { api, setCsrf } from '../lib/api.js';
import reveloLogo from '../assets/revelo-logo.png';

function loginErrorMessage(requestError) {
  const rawMessage = requestError.response?.data?.error?.message;
  if (typeof rawMessage !== 'string') return 'Unable to sign in. Please try again.';
  try {
    const issues = JSON.parse(rawMessage);
    const passwordIssue = Array.isArray(issues) && issues.find((issue) => issue.path?.includes('password'));
    if (passwordIssue?.code === 'too_small') return `Password must be at least ${passwordIssue.minimum || 8} characters.`;
    if (passwordIssue) return 'Please enter a valid password.';
  } catch {
    // The server returned a normal, user-ready message.
  }
  return rawMessage;
}

export function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const go = useNavigate();
  const login = useMutation({
    mutationFn: () => api.post('/auth/login', form),
    onSuccess: ({ data }) => {
      setCsrf(data.csrfToken);
      const user = data.user;
      // A valid user reaching a different public login entry is routed to the workspace
      // authorised by their server-issued role instead of being signed out.
      go(user.role === 'Buyer & Seller' ? '/account/dashboard' : user.role === 'Super Admin' ? '/platform/dashboard' : '/dealer/dashboard');
    },
    onError: (e) => setError(loginErrorMessage(e)),
  });
  return (
    <main className="revelo-login">
      <section className="revelo-login-shell">
        <aside className="revelo-login-aside">
          <div className="revelo-login-brand">
            <img src={reveloLogo} alt="ReVelo" />
            <div><b>ReVelo</b><span>Motor operations</span></div>
          </div>
          <div className="revelo-login-intro">
            <p>Secure dealership workspace</p>
            <h1>Run each vehicle journey with clarity.</h1>
            <span>Access is restricted to the role and dealership assigned to your account.</span>
          </div>
          <ul className="revelo-login-points">
            <li>Role-based access</li>
            <li>Dealership-scoped records</li>
            <li>Protected operational history</li>
          </ul>
        </aside>
        <div className="revelo-login-form-wrap">
          <form
            className="revelo-login-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (form.password.length < 8) {
                setError('Password must be at least 8 characters.');
                return;
              }
              setError('');
              login.mutate();
            }}
          >
            <div className="revelo-login-mobile-brand">
              <img src={reveloLogo} alt="ReVelo" /> <b>ReVelo</b>
            </div>
            <div className="revelo-login-heading">
              <p>Authorised access</p>
              <h2>Sign in to your workspace</h2>
              <span>Use the email address assigned to your ReVelo account.</span>
            </div>
            <label className="label mt-6 block">
              Email address
              <input
                className="field mt-2 h-11"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </label>
            <div className="label mt-4 block">
              <label htmlFor="login-password">Password</label>
              <span className="relative mt-2 block">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="field h-11 pr-12"
                  minLength="8"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </span>
            </div>
            {error && (
              <p className="revelo-login-error">
                {error}
              </p>
            )}
            <button
              className="revelo-login-submit"
              disabled={login.isPending}
            >
              {login.isPending ? 'Signing in…' : 'Sign in securely'}
            </button>
            <div className="revelo-login-security">
              <ShieldCheck size={16} />
              Protected with secure session authentication
            </div>
            <p className="revelo-login-footnote">
              Need public access? Use the ReVelo website to browse or sell a car.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
