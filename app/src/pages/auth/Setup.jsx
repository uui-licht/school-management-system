import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { SpinnerGap, Image as ImageIcon, CheckCircle } from '@phosphor-icons/react';
import AuthShell from './AuthShell';
import { call, getSchool, signIn } from '../../lib/api';

const field = 'w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-brand';
const L = ({ label, error, children, wide }) => (
  <label className={`block ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1 block text-xs font-bold uppercase text-slate-600">{label}</span>{children}
    {error && <span className="mt-1 block text-xs font-semibold text-kpi-red">{error}</span>}</label>
);

/**
 * First-run setup (only while no school exists): the school's details and the principal's login.
 * Needs the SETUP_CODE from server/.env, so only the person installing the server can do it.
 */
export default function Setup() {
  const nav = useNavigate();
  const [state, setState] = useState('loading'); // loading | open | done
  const [f, setF] = useState({ setupCode: '', schoolName: '', contactName: '', email: '', mobile: '', whatsapp: '', country: 'Pakistan', state: '', city: '', address: '', password: '', password2: '', logo: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef(null);
  useEffect(() => { getSchool().then((r) => setState(r.ok && r.data.setupNeeded ? 'open' : 'done')); }, []);
  if (state === 'loading') return <div className="grid h-full place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;
  if (state === 'done') return <Navigate to="/" replace />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const phone = (v) => { const d = v.replace(/\D/g, '').replace(/^0092/, '').replace(/^92/, '').replace(/^0/, ''); return d ? `+92 ${d}` : ''; };
  function pickLogo(e) {
    const x = e.target.files?.[0]; e.target.value = '';
    if (!x) return;
    if (!/^image\/(png|jpeg)$/.test(x.type) || x.size > 2 * 1024 * 1024) return setErrors({ ...errors, logo: 'PNG or JPG, up to 2 MB.' });
    const rd = new FileReader(); rd.onload = () => setF((y) => ({ ...y, logo: rd.result })); rd.readAsDataURL(x);
  }
  async function submit(e) {
    e.preventDefault();
    setMsg('');
    if (f.password !== f.password2) return setErrors({ password2: 'The passwords do not match.' });
    setBusy(true);
    const r = await call('POST', '/api/setup', { ...f, mobile: phone(f.mobile), whatsapp: phone(f.whatsapp || f.mobile) });
    if (!r.ok) { setBusy(false); setErrors(r.data.fields || {}); return setMsg(r.data.error); }
    const s = await signIn(f.email, f.password);
    setBusy(false);
    nav(s.ok ? '/erp' : '/', { replace: true });
  }
  return (
    <AuthShell wide>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Set up your school</h1>
          <p className="text-sm text-slate-500">This is done once, when the ERP is installed. You'll be the principal and can add staff, students and parents afterwards.</p>
        </div>
        <L label="Setup code (from server/.env → SETUP_CODE)" error={errors.setupCode}><input value={f.setupCode} onChange={set('setupCode')} autoComplete="off" className={`${field} font-mono`} /></L>
        <div className="grid gap-3 sm:grid-cols-2">
          <L label="School name" error={errors.schoolName}><input value={f.schoolName} onChange={set('schoolName')} className={field} /></L>
          <div>
            <span className="mb-1 block text-xs font-bold uppercase text-slate-600">Logo (optional)</span>
            <div className="flex items-center gap-2">
              {f.logo ? <img src={f.logo} alt="" className="h-10 w-10 rounded object-contain" /> : <span className="grid h-10 w-10 place-items-center rounded bg-page text-slate-400"><ImageIcon size={18} /></span>}
              <input ref={file} type="file" accept="image/png,image/jpeg" onChange={pickLogo} className="hidden" />
              <button type="button" onClick={() => file.current?.click()} className="rounded-lg border border-line px-3 py-2 text-sm font-bold">Choose</button>
            </div>
            {errors.logo && <span className="mt-1 block text-xs font-semibold text-kpi-red">{errors.logo}</span>}
          </div>
          <L label="Principal's name" error={errors.contactName}><input value={f.contactName} onChange={set('contactName')} className={field} /></L>
          <L label="Principal's email (sign-in ID)" error={errors.email}><input type="email" value={f.email} onChange={set('email')} className={field} /></L>
          <L label="Mobile" error={errors.mobile}><input value={f.mobile} onChange={set('mobile')} placeholder="03001234567" inputMode="numeric" className={field} /></L>
          <L label="WhatsApp (if different)" error={errors.whatsapp}><input value={f.whatsapp} onChange={set('whatsapp')} placeholder="03001234567" inputMode="numeric" className={field} /></L>
          <L label="City" error={errors.city}><input value={f.city} onChange={set('city')} className={field} /></L>
          <L label="Province" error={errors.state}><input value={f.state} onChange={set('state')} placeholder="e.g. Sindh" className={field} /></L>
          <L label="Address" error={errors.address} wide><input value={f.address} onChange={set('address')} className={field} /></L>
          <L label="Password (8+ characters)" error={errors.password}><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" className={field} /></L>
          <L label="Repeat password" error={errors.password2}><input type="password" value={f.password2} onChange={set('password2')} autoComplete="new-password" className={field} /></L>
        </div>
        {msg && <p className="text-sm font-semibold text-kpi-red">{msg}</p>}
        <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-60">
          {busy ? <SpinnerGap size={18} className="animate-spin" /> : <CheckCircle size={18} weight="bold" />} Create school and sign in</button>
      </form>
    </AuthShell>
  );
}
