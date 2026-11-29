import { useEffect, useState } from 'react';
import { CheckCircle, SpinnerGap, MagnifyingGlass, PaperPlaneRight } from '@phosphor-icons/react';
import { call } from '../../lib/api';
import { site } from '../../config/site';

const field = 'w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand';
const STATUS = { pending: ['Received — under review', 'text-[#B7791F]'], shortlisted: ['Shortlisted — the school will contact you', 'text-brand'],
  accepted: ['Accepted', 'text-kpi-green'], rejected: ['Not accepted', 'text-kpi-red'] };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function L({ label, req, error, children, wide }) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600">{label} {req && <span className="text-kpi-red">*</span>}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-semibold text-kpi-red">{error}</span>}
    </label>
  );
}

const empty = { name: '', fatherName: '', gender: '', dob: '', bform: '', className: '', phone: '', wa: '', email: '', address: '', previousSchool: '', bloodGroup: '', website: '' };

function ApplyForm({ cfg }) {
  const [f, setF] = useState(empty);
  const [custom, setCustom] = useState({});
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const show = (k) => !cfg.hidden.includes(k);
  const set = (k) => (e) => setF({ ...f, [k]: k === 'phone' || k === 'wa' ? e.target.value.replace(/\D/g, '').slice(0, 11) : e.target.value });

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setBusy(true);
    const norm = (p) => (p ? `+92 ${p.replace(/^0/, '')}` : '');
    const r = await call('POST', `/api/apply/${site.schoolId}`, { ...f, guardianPhone: norm(f.phone), whatsapp: norm(f.wa), custom });
    setBusy(false);
    if (!r.ok) {
      const fe = { ...(r.data.fields || {}) };
      if (fe.guardianPhone) fe.phone = fe.guardianPhone;
      setErrors(fe);
      return setMsg(r.data.error || 'Could not send the application.');
    }
    setDone(r.data.ref);
    window.scrollTo?.(0, 0);
  }

  if (done) {
    return (
      <div className="rounded-lg border border-kpi-green/40 bg-[#DFF5E6] p-6 text-slate-800">
        <p className="flex items-center gap-2 text-lg font-black"><CheckCircle size={24} className="text-kpi-green" weight="fill" /> Application received</p>
        <p className="mt-2">Your reference number is <b className="text-xl">{done}</b>. Please note it down. You can check the status below with this number and your phone number.</p>
        <button onClick={() => { setDone(null); setF(empty); setCustom({}); }} className="mt-4 text-sm font-bold text-brand">Apply for another child</button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {/* Hidden from people; bots tend to fill it in. */}
      <input type="text" name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="grid gap-4 sm:grid-cols-2">
        <L label="Child's full name" req error={errors.name}><input value={f.name} onChange={set('name')} className={field} /></L>
        <L label="Father / guardian name" req error={errors.fatherName}><input value={f.fatherName} onChange={set('fatherName')} className={field} /></L>
        <L label="Gender" req error={errors.gender}>
          <select value={f.gender} onChange={set('gender')} className={field}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option></select></L>
        <L label="Date of birth" req error={errors.dob}><input type="date" max={today()} value={f.dob} onChange={set('dob')} className={field} /></L>
        <L label="Class applying for" req error={errors.className}>
          <select value={f.className} onChange={set('className')} className={field}><option value="">Select class</option>{cfg.classes.map((c) => <option key={c}>{c}</option>)}</select></L>
        {show('bform') && <L label="B-Form No" error={errors.bform}><input value={f.bform} onChange={set('bform')} inputMode="numeric" placeholder="13 digits" className={field} /></L>}
        <L label="Guardian mobile" req error={errors.phone}><input value={f.phone} onChange={set('phone')} inputMode="numeric" placeholder="03001234567" className={field} /></L>
        {show('whatsapp') && <L label="WhatsApp" error={errors.whatsapp}><input value={f.wa} onChange={set('wa')} inputMode="numeric" placeholder="03001234567" className={field} /></L>}
        {show('email') && <L label="Email" error={errors.email}><input type="email" value={f.email} onChange={set('email')} className={field} /></L>}
        {show('previousSchool') && <L label="Previous school" error={errors.previousSchool}><input value={f.previousSchool} onChange={set('previousSchool')} className={field} /></L>}
        {show('address') && <L label="Address" error={errors.address} wide><textarea rows={2} value={f.address} onChange={set('address')} className={`${field} resize-none`} /></L>}
        {cfg.fields.map((cf) => {
          const v = custom[cf.id] ?? '';
          const setC = (e) => setCustom({ ...custom, [cf.id]: e.target.value });
          return (
            <L key={cf.id} label={cf.label} req={cf.required} error={errors[`custom_${cf.id}`]} wide={cf.type === 'textarea'}>
              {cf.type === 'textarea' ? <textarea rows={2} value={v} onChange={setC} className={`${field} resize-y`} />
                : cf.type === 'select' ? <select value={v} onChange={setC} className={field}><option value="">Select</option>{cf.options.map((o) => <option key={o}>{o}</option>)}</select>
                : cf.type === 'yesno' ? <select value={v} onChange={setC} className={field}><option value="">—</option><option value="yes">Yes</option><option value="no">No</option></select>
                : <input type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'} value={v} onChange={setC} className={field} />}
              {cf.help && <span className="mt-1 block text-xs text-slate-500">{cf.help}</span>}
            </L>
          );
        })}
      </div>
      {msg && <p className="text-sm font-semibold text-kpi-red">{msg}</p>}
      <p className="text-xs text-slate-500">By applying you agree that the school may contact you on the numbers given. Your details are used only for admission.</p>
      <button disabled={busy} className="inline-flex items-center gap-2 rounded-md bg-brand px-6 py-3 text-sm font-bold uppercase tracking-wide text-white disabled:opacity-60">
        {busy ? <SpinnerGap size={16} className="animate-spin" /> : <PaperPlaneRight size={16} />} Submit application</button>
    </form>
  );
}

function StatusCheck() {
  const [f, setF] = useState({ ref: '', phone: '' });
  const [res, setRes] = useState(null);
  async function check(e) {
    e.preventDefault();
    const r = await call('POST', `/api/apply/${site.schoolId}/status`, { ref: f.ref.trim(), phone: f.phone });
    setRes(r.ok ? r.data : { error: r.data.error });
  }
  return (
    <form onSubmit={check} className="rounded-lg border border-line bg-white p-5 shadow-card">
      <p className="mb-3 font-black text-brand-navy">Check application status</p>
      <div className="flex flex-col gap-2">
        <input value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value })} placeholder="Reference, e.g. APP-0001" className={field} aria-label="Reference number" />
        <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="numeric" placeholder="Guardian mobile" className={field} aria-label="Guardian mobile" />
        <button className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-navy px-5 py-2.5 text-sm font-bold text-white"><MagnifyingGlass size={16} /> Check</button>
      </div>
      {res?.error && <p className="mt-3 text-sm font-semibold text-kpi-red">{res.error}</p>}
      {res && !res.error && (
        <div className="mt-3 rounded-md bg-page p-3 text-sm">
          <p><b>{res.ref}</b> · {res.name} · {res.className}</p>
          <p className={`font-black ${STATUS[res.status][1]}`}>{STATUS[res.status][0]}</p>
          {res.note && <p className="mt-1 text-slate-700">{res.note}</p>}
        </div>
      )}
    </form>
  );
}

/** Online admission form on the public website (Admissions page). */
export default function OnlineApply() {
  const [cfg, setCfg] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!site.schoolId) return;
    call('GET', `/api/apply/${site.schoolId}`).then((r) => (r.ok ? setCfg(r.data) : setError(r.data.error)));
  }, []);
  if (!site.schoolId) return <p className="text-sm text-slate-500">Online admission is not set up for this website yet.</p>;
  if (error) return <p className="text-sm text-slate-500">{error}</p>;
  if (!cfg) return <SpinnerGap size={22} className="animate-spin text-brand" />;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="rounded-lg border border-line bg-white p-6 shadow-card">
        <h2 className="mb-1 text-xl font-black text-brand-navy">Apply online</h2>
        {cfg.message && <p className="mb-4 text-slate-600">{cfg.message}</p>}
        {cfg.open ? <ApplyForm cfg={cfg} /> : <p className="mt-2 rounded-md bg-page p-4 text-slate-600">Online admissions are closed at the moment. Please contact the admissions office.</p>}
      </div>
      <div><StatusCheck /></div>
    </div>
  );
}
