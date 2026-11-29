import { useEffect, useRef, useState } from 'react';
import { SpinnerGap, FloppyDisk, Globe, Plus, Trash, ArrowCounterClockwise, Image as ImageIcon, ArrowUp, ArrowDown } from '@phosphor-icons/react';
import { call } from '../../../lib/api';
import { resizeImage } from '../../../lib/websiteApi';
import { site as defaults } from '../../../config/site';
import { featureIcons } from '../../site/Home';
import { PageHead, btn, inputCls } from '../students/common';

const api = {
  get: () => call('GET', '/api/website/content'),
  save: (d) => call('PUT', '/api/website/content', d),
  reset: () => call('DELETE', '/api/website/content'),
};
const pick = (v, d) => (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) ? d : v);

// Saved content, with the sample defaults filling anything not saved yet (so the editor shows what the website shows).
function withDefaults(c) {
  return {
    heroTitle: pick(c.heroTitle, defaults.heroTitle), heroSubtitle: pick(c.heroSubtitle, defaults.heroSubtitle), whatsapp: c.whatsapp || '',
    features: pick(c.features, defaults.features).map((f) => ({ ...f })),
    about: { intro: pick(c.about?.intro, defaults.about.intro), mission: pick(c.about?.mission, defaults.about.mission), vision: pick(c.about?.vision, defaults.about.vision) },
    academics: pick(c.academics, defaults.academics).map((a) => ({ ...a })),
    admissions: { status: pick(c.admissions?.status, defaults.admissions.status), text: pick(c.admissions?.text, defaults.admissions.text),
      steps: [...pick(c.admissions?.steps, defaults.admissions.steps)] },
    faq: pick(c.faq, defaults.faq).map((f) => ({ ...f })),
    contact: { address: pick(c.contact?.address, defaults.contact.address), phone: pick(c.contact?.phone, defaults.contact.phone),
      email: pick(c.contact?.email, defaults.contact.email), hours: pick(c.contact?.hours, defaults.contact.hours), mapUrl: c.contact?.mapUrl || '' },
  };
}

const Section = ({ title, hint, children }) => (
  <section className="card space-y-3 p-5">
    <div><h2 className="text-sm font-black uppercase tracking-wide text-brand">{title}</h2>{hint && <p className="text-xs muted">{hint}</p>}</div>
    {children}
  </section>
);
const L = ({ label, children, className = '' }) => <label className={`block ${className}`}><span className="mb-1 block text-xs font-bold uppercase">{label}</span>{children}</label>;

function ImagePicker({ label, current, onPick, onRemove, wide }) {
  const ref = useRef(null);
  const [err, setErr] = useState('');
  async function choose(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { onPick(await resizeImage(f, wide ? 1920 : 400)); setErr(''); } catch (x) { setErr(x.message); }
  }
  return (
    <div>
      <span className="mb-1 block text-xs font-bold uppercase">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        {current ? <img src={current} alt="" className={`${wide ? 'h-24 w-44' : 'h-16 w-16'} rounded-lg object-cover`} />
          : <div className={`${wide ? 'h-24 w-44' : 'h-16 w-16'} grid place-items-center rounded-lg bg-page text-slate-400 dark:bg-slate-800`}><ImageIcon size={24} /></div>}
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="hidden" />
        <button type="button" onClick={() => ref.current?.click()} className={btn.ghost}>Choose image</button>
        {current && <button type="button" onClick={onRemove} className={`${btn.ghost} text-kpi-red`}>Remove</button>}
      </div>
      {err && <p className="mt-1 text-xs font-semibold text-kpi-red">{err}</p>}
    </div>
  );
}

/** My Website → Website Editor: the text and images of the public school website. */
export default function WebsiteEditor() {
  const [f, setF] = useState(null);
  const [meta, setMeta] = useState(null); // { schoolName, saved, icons }
  const [img, setImg] = useState({ hero: null, logo: null, heroData: null, logoData: null, removeHero: false, removeLogo: false });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  function load(data) {
    setF(withDefaults(data));
    setMeta({ schoolName: data.schoolName, saved: data.saved, icons: data.icons });
    setImg({ hero: data.heroImage, logo: data.logo, heroData: null, logoData: null, removeHero: false, removeLogo: false });
    setDirty(false);
  }
  useEffect(() => { api.get().then((r) => (r.ok ? load(r.data) : setMsg({ ok: false, text: r.data.error }))); }, []);
  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  if (!f) return msg ? <p className="text-sm text-kpi-red">{msg.text}</p> : <SpinnerGap size={24} className="animate-spin text-brand" />;

  const upd = (patch) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const updIn = (key, patch) => upd({ [key]: { ...f[key], ...patch } });
  const updList = (key, i, patch) => upd({ [key]: f[key].map((x, j) => (j === i ? (typeof x === 'string' ? patch : { ...x, ...patch }) : x)) });
  const addTo = (key, item) => upd({ [key]: [...f[key], item] });
  const removeFrom = (key, i) => upd({ [key]: f[key].filter((_, j) => j !== i) });
  const move = (key, i, d) => { const a = [...f[key]]; [a[i], a[i + d]] = [a[i + d], a[i]]; upd({ [key]: a }); };
  const steps = f.admissions.steps;

  async function save() {
    setBusy(true); setMsg(null);
    const r = await api.save({ ...f, ...(img.heroData && { heroImageData: img.heroData }), ...(img.logoData && { logoData: img.logoData }),
      removeHero: img.removeHero, removeLogo: img.removeLogo });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    load(r.data);
    setMsg({ ok: true, text: 'Saved. The website shows the new content now (reload it if it is open).' });
  }
  async function reset() {
    if (!window.confirm('Reset the website to the sample content? Your saved text, hero photo and logo will be removed.')) return;
    const r = await api.reset();
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    const g = await api.get();
    if (g.ok) load(g.data);
    setMsg({ ok: true, text: 'Website reset to the sample content.' });
  }
  const Ord = ({ k, i, n }) => (
    <div className="flex flex-col">
      <button type="button" disabled={i === 0} onClick={() => move(k, i, -1)} className="p-0.5 disabled:opacity-20" aria-label="Move up"><ArrowUp size={14} /></button>
      <button type="button" disabled={i === n - 1} onClick={() => move(k, i, 1)} className="p-0.5 disabled:opacity-20" aria-label="Move down"><ArrowDown size={14} /></button>
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-24">
      <PageHead group="My Website" title="Website Editor">
        <a href="/site" target="_blank" rel="noopener" className={btn.ghost}><Globe size={16} /> Open website</a>
        <button onClick={reset} className={btn.ghost}><ArrowCounterClockwise size={16} /> Reset to sample</button>
      </PageHead>
      {!meta.saved && <p className="rounded-lg bg-[#FFF3D6] p-3 text-sm font-semibold text-[#B7791F]">The website still shows sample text (marked "SAMPLE"). Replace it below and save.</p>}

      <Section title="Logo & name" hint={`The website shows your school name as registered: "${meta.schoolName}".`}>
        <ImagePicker label="Logo (square works best)" current={img.logo}
          onPick={(d) => { setImg({ ...img, logo: d, logoData: d, removeLogo: false }); setDirty(true); }}
          onRemove={() => { setImg({ ...img, logo: null, logoData: null, removeLogo: true }); setDirty(true); }} />
      </Section>

      <Section title="Home page" hint="The big banner and the three cards under it.">
        <L label="Title"><input value={f.heroTitle} onChange={(e) => upd({ heroTitle: e.target.value })} className={inputCls} /></L>
        <L label="Subtitle"><input value={f.heroSubtitle} onChange={(e) => upd({ heroSubtitle: e.target.value })} className={inputCls} /></L>
        <ImagePicker wide label="Banner photo (landscape; without one the banner is navy)" current={img.hero}
          onPick={(d) => { setImg({ ...img, hero: d, heroData: d, removeHero: false }); setDirty(true); }}
          onRemove={() => { setImg({ ...img, hero: null, heroData: null, removeHero: true }); setDirty(true); }} />
        <div className="grid gap-3 md:grid-cols-3">
          {f.features.map((x, i) => {
            const I = featureIcons[x.icon] || featureIcons.GraduationCap;
            return (
              <div key={i} className="space-y-2 rounded-lg border border-line p-3 dark:border-slate-700">
                <div className="flex items-center gap-2"><I size={24} weight="fill" className="text-brand" />
                  <select value={x.icon} onChange={(e) => updList('features', i, { icon: e.target.value })} className={inputCls} aria-label={`Card ${i + 1} icon`}>
                    {meta.icons.map((k) => <option key={k}>{k}</option>)}
                  </select></div>
                <input value={x.title} onChange={(e) => updList('features', i, { title: e.target.value })} placeholder="Card title" className={inputCls} />
                <textarea rows={3} value={x.text} onChange={(e) => updList('features', i, { text: e.target.value })} className={`${inputCls} resize-y`} />
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="About Us">
        <L label="About the school"><textarea rows={4} value={f.about.intro} onChange={(e) => updIn('about', { intro: e.target.value })} className={`${inputCls} resize-y`} /></L>
        <div className="grid gap-3 md:grid-cols-2">
          <L label="Mission"><textarea rows={3} value={f.about.mission} onChange={(e) => updIn('about', { mission: e.target.value })} className={`${inputCls} resize-y`} /></L>
          <L label="Vision"><textarea rows={3} value={f.about.vision} onChange={(e) => updIn('about', { vision: e.target.value })} className={`${inputCls} resize-y`} /></L>
        </div>
      </Section>

      <Section title="Academics" hint="One card per school level.">
        {f.academics.map((a, i) => (
          <div key={i} className="flex gap-2 rounded-lg border border-line p-3 dark:border-slate-700">
            <Ord k="academics" i={i} n={f.academics.length} />
            <div className="grid flex-1 gap-2 md:grid-cols-[1fr_1fr_2fr]">
              <input value={a.level} onChange={(e) => updList('academics', i, { level: e.target.value })} placeholder="Level, e.g. Primary" className={inputCls} />
              <input value={a.classes} onChange={(e) => updList('academics', i, { classes: e.target.value })} placeholder="Classes, e.g. Class 1 – 5" className={inputCls} />
              <textarea rows={2} value={a.text} onChange={(e) => updList('academics', i, { text: e.target.value })} className={`${inputCls} resize-y`} />
            </div>
            <button type="button" onClick={() => removeFrom('academics', i)} className="self-start p-1.5 text-kpi-red" aria-label="Remove level"><Trash size={16} /></button>
          </div>
        ))}
        {f.academics.length < 10 && <button type="button" onClick={() => addTo('academics', { level: '', classes: '', text: '' })} className={btn.ghost}><Plus size={16} /> Add level</button>}
      </Section>

      <Section title="Admissions page" hint="The online form itself is set up in My Website → Online Admissions.">
        <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
          <L label="Status line"><input value={f.admissions.status} onChange={(e) => updIn('admissions', { status: e.target.value })} placeholder="e.g. Admissions Open 2026-27" className={inputCls} /></L>
          <L label="Text"><textarea rows={3} value={f.admissions.text} onChange={(e) => updIn('admissions', { text: e.target.value })} className={`${inputCls} resize-y`} /></L>
        </div>
        <p className="text-xs font-bold uppercase">Steps</p>
        {steps.map((st, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-black text-white">{i + 1}</span>
            <input value={st} onChange={(e) => updIn('admissions', { steps: steps.map((x, j) => (j === i ? e.target.value : x)) })} className={inputCls} />
            <button type="button" onClick={() => updIn('admissions', { steps: steps.filter((_, j) => j !== i) })} className="p-1.5 text-kpi-red" aria-label="Remove step"><Trash size={16} /></button>
          </div>
        ))}
        {steps.length < 6 && <button type="button" onClick={() => updIn('admissions', { steps: [...steps, ''] })} className={btn.ghost}><Plus size={16} /> Add step</button>}
      </Section>

      <Section title="FAQ">
        {f.faq.map((q, i) => (
          <div key={i} className="flex gap-2 rounded-lg border border-line p-3 dark:border-slate-700">
            <Ord k="faq" i={i} n={f.faq.length} />
            <div className="flex-1 space-y-2">
              <input value={q.q} onChange={(e) => updList('faq', i, { q: e.target.value })} placeholder="Question" className={inputCls} />
              <textarea rows={2} value={q.a} onChange={(e) => updList('faq', i, { a: e.target.value })} placeholder="Answer" className={`${inputCls} resize-y`} />
            </div>
            <button type="button" onClick={() => removeFrom('faq', i)} className="self-start p-1.5 text-kpi-red" aria-label="Remove question"><Trash size={16} /></button>
          </div>
        ))}
        {f.faq.length < 20 && <button type="button" onClick={() => addTo('faq', { q: '', a: '' })} className={btn.ghost}><Plus size={16} /> Add question</button>}
      </Section>

      <Section title="Contact" hint="Shown on the Contact page and in the website footer.">
        <div className="grid gap-3 md:grid-cols-2">
          <L label="Address"><input value={f.contact.address} onChange={(e) => updIn('contact', { address: e.target.value })} className={inputCls} /></L>
          <L label="Phone"><input value={f.contact.phone} onChange={(e) => updIn('contact', { phone: e.target.value })} className={inputCls} /></L>
          <L label="Email"><input type="email" value={f.contact.email} onChange={(e) => updIn('contact', { email: e.target.value })} className={inputCls} /></L>
          <L label="Office hours"><input value={f.contact.hours} onChange={(e) => updIn('contact', { hours: e.target.value })} className={inputCls} /></L>
          <L label="WhatsApp button number (optional)"><input value={f.whatsapp} onChange={(e) => upd({ whatsapp: e.target.value })} placeholder="923001234567" inputMode="numeric" className={inputCls} /></L>
          <L label="Google Maps embed link (optional)"><input value={f.contact.mapUrl} onChange={(e) => updIn('contact', { mapUrl: e.target.value })} placeholder="https://www.google.com/maps/embed?pb=…" className={inputCls} /></L>
        </div>
        <p className="text-xs muted">Map: in Google Maps open your school → Share → Embed a map → copy only the link inside src="…".</p>
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-4xl items-center justify-end gap-3">
          {msg ? <p className={`mr-auto text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>
            : dirty && <p className="mr-auto text-sm muted">Unsaved changes</p>}
          <button disabled={busy || !dirty} onClick={save} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save website</button>
        </div>
      </div>
    </div>
  );
}
