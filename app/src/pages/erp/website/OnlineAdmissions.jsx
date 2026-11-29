import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SpinnerGap, X, Check, Star, Prohibit, GearSix, Globe, Phone, ArrowCounterClockwise } from '@phosphor-icons/react';
import { call } from '../../../lib/api';
import { CLASSES, SECTIONS } from '../../../data/classes';
import { localToday } from '../../../lib/financeApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const api = {
  list: (status) => call('GET', `/api/applications${status ? `?status=${status}` : ''}`),
  settings: (d) => call('PUT', '/api/applications/settings', d),
  setStatus: (id, status, note) => call('PUT', `/api/applications/${id}`, { status, note }),
  accept: (id, d) => call('POST', `/api/applications/${id}/accept`, d),
};
const STATUS = { pending: ['New', 'bg-[#FFF3D6] text-[#B7791F]'], shortlisted: ['Shortlisted', 'bg-brand/10 text-brand'],
  accepted: ['Accepted', 'bg-[#DFF5E6] text-kpi-green'], rejected: ['Rejected', 'bg-[#FDE2E4] text-kpi-red'] };
const TABS = [['pending', 'New'], ['shortlisted', 'Shortlisted'], ['accepted', 'Accepted'], ['rejected', 'Rejected'], ['', 'All']];
const age = (dob) => { const d = new Date(`${dob}T00:00:00`); const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };

function Settings({ initial, onSaved, onClose }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const toggleClass = (c) => setF({ ...f, classes: f.classes.includes(c) ? f.classes.filter((x) => x !== c) : [...f.classes, c] });
  async function save(e) {
    e.preventDefault();
    const r = await api.settings(f);
    if (!r.ok) return setError(r.data.error);
    onSaved(r.data);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Online admission settings">
      <form onSubmit={save} className="card w-full max-w-lg space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">Online admission settings</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={f.open} onChange={(e) => setF({ ...f, open: e.target.checked })} /> Accept applications on the website</label>
        <div>
          <p className="mb-1 text-xs font-bold uppercase">Classes open for admission <span className="font-normal normal-case muted">(none ticked = all classes)</span></p>
          <div className="flex flex-wrap gap-1.5">
            {CLASSES.map((c) => (
              <button type="button" key={c} onClick={() => toggleClass(c)} className={`rounded-full px-2.5 py-1 text-xs font-bold ${f.classes.includes(c) ? 'bg-brand text-white' : 'bg-page muted dark:bg-slate-800'}`}>{c}</button>
            ))}
          </div>
        </div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Message on the form (optional)</span>
          <textarea rows={2} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="e.g. Admissions for session 2026-27 close on 31 March. Entry test on Saturdays." className={`${inputCls} resize-y`} /></label>
        <p className="text-xs muted">The form uses your admission form setup, including extra fields from Students → Form Builder.</p>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button className={`${btn.primary} w-full justify-center`}>Save</button>
      </form>
    </div>
  );
}

function Detail({ a, fields, canAccept, onClose, onChanged }) {
  const [mode, setMode] = useState(null); // 'reject' | 'shortlist' | 'accept'
  const [note, setNote] = useState('');
  const [acc, setAcc] = useState({ className: a.className, section: '', admissionDate: localToday() });
  const [error, setError] = useState('');
  async function act() {
    setError('');
    const r = mode === 'accept' ? await api.accept(a.id, { ...acc, note }) : await api.setStatus(a.id, mode === 'reject' ? 'rejected' : mode === 'pending' ? 'pending' : 'shortlisted', note);
    if (!r.ok) return setError(r.data.error);
    onChanged(r.data);
  }
  const rows = [['Father / guardian', a.fatherName], ['Gender', a.gender === 'female' ? 'Female' : 'Male'], ['Date of birth', `${fmtDate(a.dob)} (age ${age(a.dob)})`],
    ['Class applied for', a.className], ['B-Form', a.bform], ['Guardian phone', a.guardianPhone], ['WhatsApp', a.whatsapp], ['Email', a.email],
    ['Previous school', a.previousSchool], ['Address', a.address],
    ...fields.map((f) => [f.label, a.custom[f.id] === 'yes' ? 'Yes' : a.custom[f.id] === 'no' ? 'No' : a.custom[f.id]])];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label={`Application ${a.ref}`}>
      <div className="card w-full max-w-2xl p-5">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div><p className="text-xs font-bold muted">{a.ref} · received {fmtDate(a.createdAt.slice(0, 10))}</p><h3 className="text-lg font-black">{a.name}</h3></div>
          <div className="flex items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS[a.status][1]}`}>{STATUS[a.status][0]}</span><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        </div>
        <dl className="grid gap-x-6 sm:grid-cols-2">
          {rows.map(([k, v]) => <div key={k} className="border-b border-line py-2 dark:border-slate-800"><dt className="text-[11px] font-bold uppercase muted">{k}</dt><dd className="font-semibold">{v || '—'}</dd></div>)}
        </dl>
        {a.note && <p className="mt-3 rounded-lg bg-page p-2 text-sm dark:bg-slate-800"><b>Note to family:</b> {a.note}</p>}
        {a.status === 'accepted' && a.studentId && <Link to={`/erp/students/${a.studentId}`} className="mt-3 inline-block text-sm font-bold text-brand">Open student record →</Link>}

        {a.status !== 'accepted' && !mode && (
          <div className="mt-4 flex flex-wrap gap-2">
            <a href={`tel:${a.guardianPhone}`} className={btn.ghost}><Phone size={16} /> Call</a>
            {a.status !== 'shortlisted' && a.status !== 'rejected' && <button onClick={() => setMode('shortlist')} className={btn.ghost}><Star size={16} /> Shortlist</button>}
            {a.status !== 'rejected' && canAccept && <button onClick={() => setMode('accept')} className={btn.primary}><Check size={16} /> Accept &amp; admit</button>}
            {a.status !== 'rejected' && <button onClick={() => setMode('reject')} className={btn.danger}><Prohibit size={16} /> Reject</button>}
            {a.status === 'rejected' && <button onClick={() => setMode('pending')} className={btn.ghost}><ArrowCounterClockwise size={16} /> Move back to New</button>}
          </div>
        )}
        {mode && (
          <div className="mt-4 space-y-2 rounded-lg bg-page p-3 dark:bg-slate-800">
            {mode === 'accept' && (
              <div className="grid grid-cols-3 gap-2">
                <label><span className="mb-1 block text-xs font-bold uppercase">Class</span><select value={acc.className} onChange={(e) => setAcc({ ...acc, className: e.target.value })} className={inputCls}>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select></label>
                <label><span className="mb-1 block text-xs font-bold uppercase">Section</span><select value={acc.section} onChange={(e) => setAcc({ ...acc, section: e.target.value })} className={inputCls}><option value="">None</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label><span className="mb-1 block text-xs font-bold uppercase">Admission date</span><input type="date" value={acc.admissionDate} onChange={(e) => setAcc({ ...acc, admissionDate: e.target.value })} className={inputCls} /></label>
              </div>
            )}
            <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls}
              placeholder={mode === 'reject' ? 'Reason (the family sees this when they check status)' : mode === 'shortlist' ? 'e.g. Entry test on Saturday 10 AM (optional, the family sees it)' : 'Note to the family (optional)'} />
            {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
            <div className="flex gap-2">
              <button onClick={act} disabled={mode === 'reject' && !note.trim()} className={mode === 'reject' ? btn.danger : btn.primary}>
                {mode === 'accept' ? 'Create student record' : mode === 'reject' ? 'Reject application' : mode === 'pending' ? 'Move back' : 'Shortlist'}</button>
              <button onClick={() => { setMode(null); setError(''); }} className={btn.ghost}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** My Website → Online Admissions: applications from the school website. */
export default function OnlineAdmissions() {
  const [tab, setTab] = useState('pending');
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [settings, setSettings] = useState(false);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.list(tab).then((r) => (r.ok ? setD(r.data) : setMsg({ ok: false, text: r.data.error }))), [tab]);
  useEffect(() => { load(); }, [load]);
  const cur = d?.items.find((x) => x.id === open);

  return (
    <div>
      <PageHead group="My Website" title="Online Admissions">
        <a href="/site/admissions#apply" target="_blank" rel="noopener" className={btn.ghost}><Globe size={16} /> View form on website</a>
        <button onClick={() => setSettings(true)} disabled={!d} className={btn.primary}><GearSix size={16} /> Settings</button>
      </PageHead>
      {d && (
        <div className={`mb-4 rounded-lg p-3 text-sm font-semibold ${d.settings.open ? 'bg-[#DFF5E6] text-kpi-green' : 'bg-[#FFF3D6] text-[#B7791F]'}`}>
          {d.settings.open ? `Applications are open on the website${d.settings.classes.length ? ` for ${d.settings.classes.join(', ')}` : ' for all classes'}.` : 'Applications are closed on the website. Open them in Settings.'}
        </div>
      )}
      <div className="card mb-4 flex flex-wrap gap-1 p-1.5">
        {TABS.map(([k, v]) => (
          <button key={k || 'all'} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm font-bold ${tab === k ? 'bg-brand text-white' : 'muted'}`}>
            {v}{k && d?.counts[k] ? ` (${d.counts[k]})` : ''}</button>
        ))}
      </div>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {!d ? <SpinnerGap size={22} className="animate-spin text-brand" /> : d.items.length === 0 ? (
        <div className="card p-8 text-center text-sm muted">No applications here.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
              <th className="p-3">Ref</th><th className="p-3">Child</th><th className="p-3">Class</th><th className="p-3">Guardian</th><th className="p-3">Received</th><th className="p-3">Status</th>
            </tr></thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {d.items.map((a) => (
                <tr key={a.id} onClick={() => setOpen(a.id)} className="cursor-pointer hover:bg-page dark:hover:bg-slate-800">
                  <td className="p-3 font-mono text-xs font-bold">{a.ref}</td>
                  <td className="p-3"><p className="font-bold">{a.name}</p><p className="text-xs muted">{a.gender === 'female' ? 'Girl' : 'Boy'} · age {age(a.dob)}</p></td>
                  <td className="p-3">{a.className}</td>
                  <td className="p-3"><p>{a.fatherName}</p><p className="text-xs muted">{a.guardianPhone}</p></td>
                  <td className="p-3 text-xs">{fmtDate(a.createdAt.slice(0, 10))}</td>
                  <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS[a.status][1]}`}>{STATUS[a.status][0]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {settings && <Settings initial={d.settings} onClose={() => setSettings(false)} onSaved={() => { setSettings(false); load(); }} />}
      {cur && <Detail key={cur.id} a={cur} fields={d.fields} canAccept={d.canAccept} onClose={() => setOpen(null)}
        onChanged={(x) => { setOpen(null); load(); setMsg({ ok: true, text: x.status === 'accepted' ? `${x.name} admitted. Student record created.` : `${x.ref} is now ${STATUS[x.status][0].toLowerCase()}.` }); }} />}
    </div>
  );
}
