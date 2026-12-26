import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  HeartHandshake,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { AuthUser, UserRole } from '../types';
import {
  demoLogin,
  exchangeFirebaseIdToken,
  loginCaretaker,
  loginPatient,
  signupCaretaker,
} from '../lib/api';
import { signInWithGoogleForIdToken } from '../lib/firebase';

const HERO_IMAGE = '/src/assets/images/carenest_login_hero_1798284383103.jpg';

interface LoginViewProps {
  onAuthenticated: (user: AuthUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function LoginView({ onAuthenticated, onNotify }: LoginViewProps) {
  const [role, setRole] = useState<UserRole>('caretaker');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [heroError, setHeroError] = useState(false);

  // Caretaker fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Patient fields
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState<UserRole | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    setErrorMsg(null);
    if (nextRole === 'patient') {
      setMode('login');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (role === 'caretaker') {
      if (mode === 'signup' && name.trim().length < 2) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (!email.trim() || !email.includes('@')) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
      if (password.length < (mode === 'signup' ? 6 : 1)) {
        setErrorMsg(
          mode === 'signup'
            ? 'Password must be at least 6 characters.'
            : 'Please enter your password.',
        );
        return;
      }

      setSubmitting(true);
      try {
        const user =
          mode === 'signup'
            ? await signupCaretaker({ name: name.trim(), email: email.trim(), password })
            : await loginCaretaker({ email: email.trim(), password });
        onNotify(
          'success',
          mode === 'signup'
            ? `Welcome to CareNest, ${user.name}.`
            : `Signed in as ${user.name}.`,
        );
        onAuthenticated(user);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Patient login
    if (!identifier.trim()) {
      setErrorMsg('Please enter your Room Number, Name, or Patient ID.');
      return;
    }
    if (pin.trim().length < 4) {
      setErrorMsg('Please enter your 4+ digit PIN.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginPatient({ identifier: identifier.trim(), pin: pin.trim() });
      onNotify('success', `Welcome back, ${user.name}.`);
      onAuthenticated(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (demoRole: UserRole) => {
    setErrorMsg(null);
    setDemoLoading(demoRole);
    try {
      const user = await demoLogin(demoRole);
      onNotify(
        'success',
        demoRole === 'caretaker'
          ? 'Opened demo caretaker workspace.'
          : `Welcome, ${user.name}.`,
      );
      onAuthenticated(user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start demo session.');
    } finally {
      setDemoLoading(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      const idToken = await signInWithGoogleForIdToken();
      const user = await exchangeFirebaseIdToken(idToken);
      onNotify('success', `Signed in as ${user.name}.`);
      onAuthenticated(user);
    } catch (err) {
      const message =
        err instanceof Error && !err.message.includes('popup-closed')
          ? err.message
          : 'Google sign-in was cancelled.';
      setErrorMsg(message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAF9] flex flex-col lg:grid lg:grid-cols-12 items-stretch">
      {/* Left warm conservatory editorial panel */}
      <section className="relative lg:col-span-6 xl:col-span-7 bg-[#0F766E] overflow-hidden min-h-[280px] lg:min-h-screen flex flex-col justify-between p-8 sm:p-12">
        {!heroError ? (
          <img
            src={HERO_IMAGE}
            alt="Sunlit CareNest senior living conservatory lounge"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#134E4A]" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0D2E2B]/90 via-[#0D2E2B]/40 to-[#0D2E2B]/25"
        />

        <div className="relative z-10 flex items-center gap-2.5 text-white">
          <span className="h-10 w-10 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
            <HeartHandshake className="h-5 w-5 text-[#CCFBF1]" aria-hidden="true" />
          </span>
          <span className="text-xl font-bold tracking-tight">CareNest</span>
        </div>

        <div className="relative z-10 max-w-xl pt-12 lg:pt-0">
          <h1 className="text-3xl sm:text-4xl xl:text-5xl font-semibold text-white leading-[1.12] tracking-tight [text-wrap:balance]">
            Calm, dependable medication care for every resident.
          </h1>
          <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed max-w-lg">
            Daily schedules, automatic stock tracking, and a gentle read-only portal built for
            caretakers and seniors alike.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[#CCFBF1]">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              Secure cloud records
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-white/40">
              ·
            </span>
            <span className="whitespace-nowrap">Real-time stock alerts</span>
            <span aria-hidden="true" className="hidden sm:inline text-white/40">
              ·
            </span>
            <span className="whitespace-nowrap">Senior-friendly view</span>
          </div>
        </div>
      </section>

      {/* Right crisp white sign-in panel */}
      <section className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-12 bg-[#F8FAF9]">
        <div className="w-full max-w-md animate-fade-in">
          <div className="bg-white rounded-2xl border border-[#E3EAE8] p-7 sm:p-8 shadow-sm">
            <h2 className="text-2xl font-semibold text-[#142322] tracking-tight">
              {role === 'caretaker'
                ? mode === 'login'
                  ? 'Sign in to CareNest'
                  : 'Create caretaker account'
                : 'Resident portal sign in'}
            </h2>
            <p className="mt-1.5 text-sm text-[#526664]">
              {role === 'caretaker'
                ? 'Manage daily doses, refill levels, and resident notes.'
                : 'View today’s medicine times and remaining supply.'}
            </p>

            {/* Role segmented toggle */}
            <div
              role="tablist"
              aria-label="Choose your role"
              className="mt-6 grid grid-cols-2 gap-1 p-1 bg-[#F1F5F4] rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={role === 'caretaker'}
                onClick={() => handleRoleChange('caretaker')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
                  role === 'caretaker'
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-[#526664] hover:text-[#142322]'
                }`}
              >
                <Stethoscope className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Caretaker</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={role === 'patient'}
                onClick={() => handleRoleChange('patient')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
                  role === 'patient'
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-[#526664] hover:text-[#142322]'
                }`}
              >
                <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Patient (Resident)</span>
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {role === 'caretaker' ? (
                <>
                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="caretaker-name"
                        className="block text-sm font-medium text-[#142322] mb-1.5"
                      >
                        Full name
                      </label>
                      <input
                        id="caretaker-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Sarah Chen"
                        className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] placeholder:text-[#849996] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="caretaker-email"
                      className="block text-sm font-medium text-[#142322] mb-1.5"
                    >
                      Email address
                    </label>
                    <input
                      id="caretaker-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@carehome.org"
                      className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] placeholder:text-[#849996] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="caretaker-password"
                      className="block text-sm font-medium text-[#142322] mb-1.5"
                    >
                      Password
                    </label>
                    <input
                      id="caretaker-password"
                      type="password"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                      className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-2.5 text-sm text-[#142322] placeholder:text-[#849996] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="patient-identifier"
                      className="block text-sm font-medium text-[#142322] mb-1.5"
                    >
                      Room Number, Name, or Patient ID
                    </label>
                    <input
                      id="patient-identifier"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. 101-A or Arthur"
                      className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-3 text-base text-[#142322] placeholder:text-[#849996] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="patient-pin"
                      className="block text-sm font-medium text-[#142322] mb-1.5"
                    >
                      Personal PIN
                    </label>
                    <input
                      id="patient-pin"
                      type="password"
                      inputMode="numeric"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Enter your PIN (e.g. 2026)"
                      className="w-full rounded-xl border border-[#D4DFDC] bg-white px-3.5 py-3 text-base text-[#142322] placeholder:text-[#849996] font-mono focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting || demoLoading !== null || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                <span>
                  {submitting
                    ? 'Please wait...'
                    : role === 'caretaker'
                      ? mode === 'login'
                        ? 'Sign in as Caretaker'
                        : 'Create Account'
                      : 'View My Schedule'}
                </span>
                {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </form>

            {role === 'caretaker' && (
              <>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'login' ? 'signup' : 'login');
                      setErrorMsg(null);
                    }}
                    className="text-[#0F766E] hover:text-[#115E59] font-medium"
                  >
                    {mode === 'login' ? 'New caretaker? Sign up' : 'Already have an account? Sign in'}
                  </button>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={googleLoading || submitting || demoLoading !== null}
                    className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-[#D4DFDC] bg-white hover:bg-[#F8FAF9] disabled:opacity-60 text-sm font-medium text-[#142322] transition-colors"
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                    <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
                  </button>
                </div>
              </>
            )}

            {/* Quick Demo Login divider */}
            <div className="mt-6 pt-5 border-t border-[#E3EAE8]">
              <p className="text-xs font-medium text-[#526664] mb-3">Quick Demo Login</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDemo('caretaker')}
                  disabled={demoLoading !== null || submitting || googleLoading}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#B8ECE3] text-[#0F766E] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Stethoscope className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{demoLoading === 'caretaker' ? 'Loading...' : 'Demo Caretaker'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDemo('patient')}
                  disabled={demoLoading !== null || submitting || googleLoading}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#F8FAF9] hover:bg-[#EAF1EF] border border-[#DCE5E2] text-[#142322] text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <UserRound className="h-4 w-4 shrink-0 text-[#526664]" aria-hidden="true" />
                  <span>{demoLoading === 'patient' ? 'Loading...' : 'Demo Patient'}</span>
                </button>
              </div>
              <p className="mt-2.5 text-xs text-[#6B807D]">
                Sample resident login: ID <span className="font-mono text-[#142322]">101-A</span> · PIN{' '}
                <span className="font-mono text-[#142322]">2026</span>
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
