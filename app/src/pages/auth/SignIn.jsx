import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { EnvelopeSimple, LockSimple, Eye, EyeSlash, SignIn as SignInIcon, SpinnerGap } from '@phosphor-icons/react';
import AuthShell, { SchoolBrand } from './AuthShell';
import { signIn, getSchool } from '../../lib/api';
import { applyTheme } from '../../lib/theme';
import { call } from '../../lib/api';

/** The one sign-in page: staff (email), students (admission no) and parents (phone). */
export default function SignIn() {
  const nav = useNavigate();
  const [school, setSchool] = useState(undefined); // undefined = loading, null = not set up
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getSchool().then((r) => {
      if (!r.ok) return setError(r.data.error || 'Could not reach the server.');
      setSchool(r.data.setupNeeded ? null : r.data.school);
      if (r.data.school) call('GET', `/api/design/public/${r.data.school.schoolId}`).then((d) => d.ok && applyTheme(d.data));
    });
  }, []);
  if (school === null) return <Navigate to="/setup" replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim()) return setError('Enter your email, admission no or phone number.');
    if (!password) return setError('Enter your password.');
    setBusy(true);
    const r = await signIn(email.trim(), password);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    nav(['student', 'parent'].includes(r.role) ? '/app' : '/erp', { replace: true }); // students & parents use the app
  }

  return (
    <AuthShell school={school}>
      <div className="mx-auto w-full max-w-xs">
        {school === undefined && !error ? <SpinnerGap size={24} className="animate-spin text-brand" /> : <SchoolBrand school={school} />}
        <h1 className="mt-8 text-3xl font-black text-slate-900">Sign in</h1>
        <p className="mt-1 text-sm text-slate-500">Staff: email · Students: admission no · Parents: mobile number</p>
        <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
          <label className="flex items-center gap-3 border-b-2 border-line py-2 focus-within:border-brand">
            <EnvelopeSimple size={20} className="text-brand" />
            <input autoFocus autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email, admission no or phone" aria-label="Email, admission no or phone" className="w-full bg-transparent outline-none placeholder:text-slate-400" />
          </label>
          <label className="flex items-center gap-3 border-b-2 border-line py-2 focus-within:border-brand">
            <LockSimple size={20} className="text-brand" />
            <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" aria-label="Password" className="w-full bg-transparent outline-none placeholder:text-slate-400" />
            <button type="button" onClick={() => setShow(!show)} className="text-slate-400" aria-label="Show password">{show ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
          </label>
          {error && <p className="text-xs font-semibold text-kpi-red">{error}</p>}
          <button disabled={busy || school === undefined} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-bold text-white hover:bg-brand-dark disabled:opacity-70">
            {busy ? <SpinnerGap size={20} className="animate-spin" /> : <SignInIcon size={20} weight="bold" />} Sign In
          </button>
          <p className="text-center text-xs text-slate-500">Forgot your password? Ask the school office to reset it.</p>
        </form>
      </div>
    </AuthShell>
  );
}
