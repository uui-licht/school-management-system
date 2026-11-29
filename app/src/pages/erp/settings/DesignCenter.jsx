import { useEffect, useRef, useState } from 'react';
import { SpinnerGap, FloppyDisk, Image as ImageIcon, Warning, CheckCircle, GraduationCap, House, SquaresFour, Bell } from '@phosphor-icons/react';
import { call, fetchMe } from '../../../lib/api';
import { applyTheme, contrastWithWhite, isHex, DEFAULT_THEME } from '../../../lib/theme';
import { PageHead, btn, inputCls } from '../students/common';

const PRESETS = [
  { name: 'Royal blue', primary: '#1F4FD6', accent: '#F2B01E', navy: '#0B1B3F' },
  { name: 'Forest green', primary: '#1F7A4D', accent: '#F2B01E', navy: '#0E2A1C' },
  { name: 'Maroon', primary: '#8E1B3A', accent: '#E8B33C', navy: '#2A0A14' },
  { name: 'Teal', primary: '#0F766E', accent: '#F59E0B', navy: '#0B2A28' },
  { name: 'Purple', primary: '#6D28D9', accent: '#FBBF24', navy: '#1E1035' },
  { name: 'Sky blue', primary: '#0369A1', accent: '#F97316', navy: '#0B2235' },
];
const L = ({ label, error, children, className = '' }) => (
  <label className={`block ${className}`}><span className="mb-1 block text-xs font-bold uppercase">{label}</span>{children}
    {error && <span className="mt-1 block text-xs font-semibold text-kpi-red">{error}</span>}</label>
);

function ColorField({ label, hint, value, onChange }) {
  return (
    <div>
      <span className="mb-1 block text-xs font-bold uppercase">{label}</span>
      <div className="flex items-center gap-2">
        <input type="color" value={isHex(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-10 w-14 cursor-pointer rounded border border-line" aria-label={label} />
        <input value={value} onChange={(e) => onChange(e.target.value.trim())} maxLength={7} className={`${inputCls} !w-28 font-mono`} aria-label={`${label} hex code`} />
      </div>
      {hint && <p className="mt-1 text-xs muted">{hint}</p>}
    </div>
  );
}

/** Live preview with the chosen colours (inline styles, so the rest of the page keeps the saved theme until you save). */
function Preview({ c, logo, name }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="overflow-hidden rounded-xl border border-line dark:border-slate-700">
        <p className="bg-page px-2 py-1 text-[10px] font-bold uppercase muted dark:bg-slate-800">ERP</p>
        <div className="flex h-40">
          <div className="w-24 space-y-1.5 p-2 text-white" style={{ background: c.primary }}>
            <div className="flex items-center gap-1 text-[10px] font-black"><GraduationCap size={14} weight="fill" /> Menu</div>
            {['Dashboard', 'Students', 'Finance'].map((x, i) => <div key={x} className="rounded px-1.5 py-1 text-[9px]" style={{ background: i === 0 ? 'rgba(255,255,255,.2)' : 'transparent' }}>{x}</div>)}
          </div>
          <div className="flex-1 space-y-2 bg-page p-2 dark:bg-slate-900">
            <div className="rounded-md p-2 text-[10px] font-bold text-white" style={{ background: c.primary }}>Total students · 420</div>
            <button className="rounded-md px-2 py-1 text-[10px] font-bold text-white" style={{ background: c.primary }}>Save</button>
            <span className="ml-1 rounded-full px-2 py-0.5 text-[9px] font-bold" style={{ background: `${c.primary}1A`, color: c.primary }}>Badge</span>
          </div>
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-line dark:border-slate-700">
        <p className="bg-page px-2 py-1 text-[10px] font-bold uppercase muted dark:bg-slate-800">Website & app</p>
        <div className="h-40">
          <div className="flex items-center gap-1.5 bg-white px-2 py-1.5">
            {logo ? <img src={logo} alt="" className="h-5 w-5 object-contain" /> : <span className="grid h-5 w-5 place-items-center rounded-full text-[8px]" style={{ background: c.navy, color: c.accent }}>★</span>}
            <span className="truncate text-[10px] font-black uppercase italic" style={{ color: c.navy }}>{name}</span>
          </div>
          <div className="h-16 p-2" style={{ background: c.navy }}>
            <p className="text-[8px] font-bold uppercase" style={{ color: c.accent }}>{name}</p>
            <p className="text-[11px] font-black italic text-white">Welcome</p>
          </div>
          <div className="flex justify-around border-t border-line bg-white py-2">
            {[House, SquaresFour, Bell].map((I, i) => <span key={i} className="grid h-6 w-8 place-items-center rounded-md" style={i === 0 ? { background: c.primary, color: '#fff' } : { color: '#64748b' }}><I size={14} /></span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Settings → Design Center (principal): school profile, logo and colours used across the ERP, app, website and prints. */
export default function DesignCenter() {
  const [d, setD] = useState(null);
  const [colors, setColors] = useState(null);
  const [logo, setLogo] = useState({ preview: null, data: null });
  const [profile, setProfile] = useState(null);
  const [perr, setPerr] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState('');
  const file = useRef(null);
  useEffect(() => {
    call('GET', '/api/design').then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.data.error });
      setD(r.data); setColors({ primary: r.data.primary, accent: r.data.accent, navy: r.data.navy });
      setLogo({ preview: r.data.logo, data: null }); setProfile(r.data.profile);
    });
  }, []);
  if (!d) return msg ? <p className="text-sm font-semibold text-kpi-red">{msg.text}</p> : <SpinnerGap size={24} className="animate-spin text-brand" />;
  if (!profile) return <p className="card p-6 text-sm muted">Only the principal can change the school design.</p>;

  const valid = isHex(colors.primary) && isHex(colors.accent) && isHex(colors.navy);
  const lightPrimary = isHex(colors.primary) && contrastWithWhite(colors.primary) < 3;
  const lightNavy = isHex(colors.navy) && contrastWithWhite(colors.navy) < 4.5;
  const dirty = colors.primary !== d.primary || colors.accent !== d.accent || colors.navy !== d.navy || logo.data;

  function pickLogo(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type)) return setMsg({ ok: false, text: 'The logo must be a PNG or JPG image.' });
    if (f.size > 2 * 1024 * 1024) return setMsg({ ok: false, text: 'The logo must be 2 MB or smaller.' });
    const rd = new FileReader();
    rd.onload = () => setLogo({ preview: rd.result, data: rd.result });
    rd.readAsDataURL(f);
  }
  async function saveDesign() {
    setBusy('design'); setMsg(null);
    const r = await call('PUT', '/api/design', { ...colors, ...(logo.data && { logoData: logo.data }) });
    setBusy('');
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    applyTheme(r.data);
    window.dispatchEvent(new Event('theme-changed'));
    setD({ ...d, ...r.data }); setLogo({ preview: r.data.logo, data: null });
    setMsg({ ok: true, text: 'Design saved. The ERP, app, website, ID cards and certificates now use it.' });
  }
  async function saveProfile(e) {
    e.preventDefault();
    setBusy('profile'); setMsg(null);
    const r = await call('PUT', '/api/design/profile', profile);
    setBusy('');
    if (!r.ok) { setPerr(r.data.fields || {}); return setMsg({ ok: false, text: r.data.error }); }
    setPerr({}); setProfile(r.data);
    await fetchMe(); // refresh the cached school name shown in the sidebar
    window.dispatchEvent(new Event('theme-changed'));
    setMsg({ ok: true, text: 'School profile saved.' });
  }
  const setP = (k) => (e) => setProfile({ ...profile, [k]: e.target.value });

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHead group="Settings" title="Design Center" />
      {msg && <p className={`flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>}

      <section className="card space-y-4 p-5">
        <h2 className="text-sm font-black uppercase tracking-wide text-brand">Logo & colours</h2>
        <div className="flex flex-wrap items-center gap-4">
          {logo.preview ? <img src={logo.preview} alt="School logo" className="h-20 w-20 rounded-lg border border-line bg-white object-contain p-1" />
            : <div className="grid h-20 w-20 place-items-center rounded-lg bg-page text-slate-400 dark:bg-slate-800"><ImageIcon size={28} /></div>}
          <div>
            <input ref={file} type="file" accept="image/png,image/jpeg" onChange={pickLogo} className="hidden" />
            <button onClick={() => file.current?.click()} className={btn.ghost}>Change logo</button>
            <p className="mt-1 text-xs muted">PNG or JPG, square works best, up to 2 MB. Shown in the ERP, app, website, ID cards and certificates.</p>
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-bold uppercase">Ready-made colour sets</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.name} onClick={() => setColors({ primary: p.primary, accent: p.accent, navy: p.navy })} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs font-bold ${colors.primary === p.primary ? 'border-brand ring-2 ring-brand/30' : 'border-line dark:border-slate-700'}`}>
                <span className="flex"><span className="h-4 w-4 rounded-l" style={{ background: p.primary }} /><span className="h-4 w-4" style={{ background: p.accent }} /><span className="h-4 w-4 rounded-r" style={{ background: p.navy }} /></span>{p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <ColorField label="Main colour" hint="Sidebar, buttons, app header" value={colors.primary} onChange={(v) => setColors({ ...colors, primary: v })} />
          <ColorField label="Accent colour" hint="Highlights and small labels" value={colors.accent} onChange={(v) => setColors({ ...colors, accent: v })} />
          <ColorField label="Dark colour" hint="Website banner and footer" value={colors.navy} onChange={(v) => setColors({ ...colors, navy: v })} />
        </div>
        {(lightPrimary || lightNavy) && <p className="flex items-center gap-2 text-sm font-semibold text-kpi-amber"><Warning size={18} /> {lightPrimary ? 'The main colour' : 'The dark colour'} is too light for white text. Choose a darker shade.</p>}
        {valid && <Preview c={colors} logo={logo.preview} name={profile.name} />}
        <div className="flex flex-wrap justify-end gap-2">
          <button onClick={() => setColors({ primary: DEFAULT_THEME.primary, accent: DEFAULT_THEME.accent, navy: DEFAULT_THEME.navy })} className={btn.ghost}>Default colours</button>
          <button disabled={busy === 'design' || !valid || lightPrimary || lightNavy || !dirty} onClick={saveDesign} className={btn.primary}>
            {busy === 'design' ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save design</button>
        </div>
      </section>

      <form onSubmit={saveProfile} className="card space-y-4 p-5">
        <div><h2 className="text-sm font-black uppercase tracking-wide text-brand">School profile</h2>
          <p className="text-xs muted">School ID <b>{profile.schoolId}</b> and web address <b>{profile.subdomain}</b> can't be changed.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <L label="School name" error={perr.name}><input value={profile.name} onChange={setP('name')} className={inputCls} /></L>
          <L label="Contact person" error={perr.contactName}><input value={profile.contactName} onChange={setP('contactName')} className={inputCls} /></L>
          <L label="Email" error={perr.email}><input type="email" value={profile.email} onChange={setP('email')} className={inputCls} /></L>
          <L label="Mobile (e.g. +92 3001234567)" error={perr.mobile}><input value={profile.mobile} onChange={setP('mobile')} className={inputCls} /></L>
          <L label="WhatsApp" error={perr.whatsapp}><input value={profile.whatsapp} onChange={setP('whatsapp')} className={inputCls} /></L>
          <L label="City" error={perr.city}><input value={profile.city} onChange={setP('city')} className={inputCls} /></L>
          <L label="Province / state" error={perr.state}><input value={profile.state} onChange={setP('state')} className={inputCls} /></L>
          <L label="Country" error={perr.country}><input value={profile.country} onChange={setP('country')} className={inputCls} /></L>
          <L label="Address" error={perr.address} className="sm:col-span-2"><input value={profile.address} onChange={setP('address')} className={inputCls} /></L>
        </div>
        <p className="text-xs muted">The school name and contact details appear on challans, certificates, ID cards, the website and the app.</p>
        <div className="flex justify-end"><button disabled={busy === 'profile'} className={btn.primary}>{busy === 'profile' ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save profile</button></div>
      </form>
    </div>
  );
}
