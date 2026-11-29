import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, SpinnerGap, X, PencilSimple, Trash, PushPin, WhatsappLogo, Megaphone, ChatCircleText, CheckCircle, Eye } from '@phosphor-icons/react';
import { commApi, NOTICE_CATEGORIES, COMPLAINT_CATEGORIES } from '../../../lib/api';
import { localToday } from '../../../lib/financeApi';
import { CLASSES, classLabel } from '../../../data/classes';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const ROLE_LABEL = { students: 'Students', parents: 'Parents', staff: 'Staff' };
const audienceText = (a) => `${a.roles.map((r) => ROLE_LABEL[r]).join(', ')}${a.classes.length ? ` · ${a.classes.join(', ')}` : ' · all classes'}`;
const blank = () => ({ title: '', body: '', category: 'notice', audience: { roles: ['students', 'parents'], classes: [] }, publishOn: localToday(), expiresOn: '', eventDate: '', pinned: false });

function NoticeForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toggleRole = (r) => setF({ ...f, audience: { ...f.audience, roles: f.audience.roles.includes(r) ? f.audience.roles.filter((x) => x !== r) : [...f.audience.roles, r] } });
  const toggleClass = (c) => setF({ ...f, audience: { ...f.audience, classes: f.audience.classes.includes(c) ? f.audience.classes.filter((x) => x !== c) : [...f.audience.classes, c] } });
  async function save(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const body = { ...f, expiresOn: f.expiresOn || null, eventDate: f.eventDate || null };
    const r = f.id ? await commApi.update(f.id, body) : await commApi.create(body);
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onSaved();
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Notice">
      <form onSubmit={save} className="card w-full max-w-xl space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit notice' : 'New notice'}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Title</span><input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Message</span><textarea rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} className={`${inputCls} resize-y`} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Type</span>
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={inputCls}>
              {Object.entries(NOTICE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Event / holiday date</span><input type="date" value={f.eventDate || ''} onChange={(e) => setF({ ...f, eventDate: e.target.value })} className={inputCls} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Show from</span><input type="date" value={f.publishOn} onChange={(e) => setF({ ...f, publishOn: e.target.value })} className={inputCls} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Hide after (optional)</span><input type="date" value={f.expiresOn || ''} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} className={inputCls} /></label>
        </div>
        <fieldset>
          <legend className="mb-1 text-xs font-bold uppercase">Send to</legend>
          <div className="flex flex-wrap gap-3">
            {Object.entries(ROLE_LABEL).map(([k, v]) => <label key={k} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.audience.roles.includes(k)} onChange={() => toggleRole(k)} /> {v}</label>)}
          </div>
        </fieldset>
        {(f.audience.roles.includes('students') || f.audience.roles.includes('parents')) && (
          <fieldset>
            <legend className="mb-1 text-xs font-bold uppercase">Classes <span className="font-normal normal-case muted">(none ticked = all classes)</span></legend>
            <div className="flex flex-wrap gap-1.5">
              {CLASSES.map((c) => (
                <button type="button" key={c} onClick={() => toggleClass(c)} className={`rounded-full px-2.5 py-1 text-xs font-bold ${f.audience.classes.includes(c) ? 'bg-brand text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{c}</button>
              ))}
            </div>
          </fieldset>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> Pin to the top</label>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button disabled={busy} className={`${btn.primary} w-full justify-center`}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <Megaphone size={16} />} {f.id ? 'Save notice' : 'Publish notice'}</button>
      </form>
    </div>
  );
}

function Notices() {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const load = useCallback(() => commApi.notices().then((r) => setRows(r.ok ? r.data : [])), []);
  useEffect(() => { load(); }, [load]);
  const today = localToday();

  async function del(n) {
    if (!confirm(`Delete "${n.title}"? Students and parents will no longer see it.`)) return;
    await commApi.remove(n.id); load();
  }
  const share = (n) => `https://wa.me/?text=${encodeURIComponent(`*${n.title}*\n\n${n.body}`)}`;
  const state = (n) => (n.publishOn > today ? ['Scheduled', 'text-[#B7791F]'] : n.expiresOn && n.expiresOn < today ? ['Expired', 'muted'] : ['Live', 'text-kpi-green']);

  return (
    <>
      <div className="mb-3 flex justify-end"><button onClick={() => setForm(blank())} className={btn.primary}><Plus size={16} weight="bold" /> New notice</button></div>
      {!rows ? <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
        : rows.length === 0 ? (
          <div className="card flex flex-col items-center gap-2 p-12 text-center"><Megaphone size={40} className="text-brand" /><p className="font-bold">No notices yet</p>
            <p className="max-w-md text-sm muted">Notices appear in the student & parent app (Alerts), on staff home pages and on the dashboard.</p></div>
        ) : (
          <div className="space-y-3">
            {rows.map((n) => {
              const [st, tone] = state(n);
              return (
                <article key={n.id} className="card p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        {n.pinned && <PushPin size={14} weight="fill" className="text-brand" />}
                        <b>{n.title}</b>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${NOTICE_CATEGORIES[n.category].tone}`}>{NOTICE_CATEGORIES[n.category].label}</span>
                        <span className={`text-[11px] font-bold uppercase ${tone}`}>{st}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{n.body}</p>
                      <p className="mt-2 text-xs muted">
                        To {audienceText(n.audience)} · from {fmtDate(n.publishOn)}{n.expiresOn ? ` to ${fmtDate(n.expiresOn)}` : ''}{n.eventDate ? ` · date ${fmtDate(n.eventDate)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {n.appUsers > 0 && <span className="mr-2 inline-flex items-center gap-1 text-xs muted" title="Opened in the app"><Eye size={14} /> {n.read}/{n.appUsers}</span>}
                      <a href={share(n)} target="_blank" rel="noreferrer" className={`${btn.ghost} px-2`} title="Share on WhatsApp" aria-label="Share on WhatsApp"><WhatsappLogo size={16} className="text-[#25D366]" /></a>
                      <button onClick={() => setForm({ ...n, expiresOn: n.expiresOn || '', eventDate: n.eventDate || '' })} className={`${btn.ghost} px-2`} aria-label="Edit"><PencilSimple size={16} /></button>
                      <button onClick={() => del(n)} className={`${btn.ghost} px-2`} aria-label="Delete"><Trash size={16} /></button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      {form && <NoticeForm initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
    </>
  );
}

const STATUS = { open: ['Open', 'bg-[#FDE2E4] text-kpi-red'], in_progress: ['In progress', 'bg-[#FFF3D6] text-[#B7791F]'], closed: ['Closed', 'bg-[#DFF5E6] text-kpi-green'] };

function ComplaintCard({ c, onSaved }) {
  const [reply, setReply] = useState(c.response || '');
  const [status, setStatus] = useState(c.status);
  const [msg, setMsg] = useState(null);
  const dirty = reply !== (c.response || '') || status !== c.status;
  async function save() {
    const r = await commApi.updateComplaint(c.id, { status, response: reply });
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setMsg({ ok: true, text: 'Saved. The parent/student can see your reply in the app.' });
    onSaved(r.data);
  }
  return (
    <article className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2"><b>{c.subject}</b><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS[c.status][1]}`}>{STATUS[c.status][0]}</span></p>
          <p className="text-xs muted">{COMPLAINT_CATEGORIES[c.category]} · {c.student.name} ({classLabel(c.student)}) · raised by {c.raisedBy ? `${c.raisedBy.role} ${c.raisedBy.role === 'parent' ? `(${c.raisedBy.name})` : ''}` : '—'} · {fmtDate(c.createdAt.slice(0, 10))}</p>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-line rounded-lg bg-page p-3 text-sm dark:bg-slate-800">{c.message}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_170px_auto] sm:items-start">
        <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply to the parent/student…" className={`${inputCls} resize-y`} aria-label="Reply" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls} aria-label="Status">
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
        </select>
        <button disabled={!dirty} onClick={save} className={btn.primary}>Save</button>
      </div>
      {msg && <p className={`mt-2 flex items-center gap-1 text-xs font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={14} weight="fill" />}{msg.text}</p>}
    </article>
  );
}

function Complaints() {
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState(null);
  useEffect(() => { setRows(null); commApi.complaints(status).then((r) => setRows(r.ok ? r.data : [])); }, [status]);
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {[['', 'All'], ['open', 'Open'], ['in_progress', 'In progress'], ['closed', 'Closed']].map(([v, l]) => (
          <button key={l} onClick={() => setStatus(v)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${status === v ? 'bg-brand text-white' : 'bg-white text-slate-600 shadow-card dark:bg-slate-900 dark:text-slate-300'}`}>{l}</button>
        ))}
      </div>
      {!rows ? <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
        : rows.length === 0 ? <div className="card flex flex-col items-center gap-2 p-12 text-center"><ChatCircleText size={40} className="text-brand" /><p className="font-bold">No complaints</p><p className="text-sm muted">Complaints raised by students and parents in the app appear here.</p></div>
          : <div className="space-y-3">{rows.map((c) => <ComplaintCard key={c.id} c={c} onSaved={(u) => setRows((x) => x.map((y) => (y.id === u.id ? u : y)))} />)}</div>}
    </>
  );
}

/** Communication: notices (announcements) and the complaints inbox. */
export default function Communication() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'complaints' ? 'complaints' : 'notices';
  return (
    <div className="mx-auto max-w-5xl">
      <PageHead group="Communication" title={tab === 'complaints' ? 'Complaints' : 'Notices'}>
        <div className="flex rounded-lg bg-white p-1 shadow-card dark:bg-slate-900">
          {[['notices', 'Notices', Megaphone], ['complaints', 'Complaints', ChatCircleText]].map(([k, l, I]) => (
            <button key={k} onClick={() => setParams(k === 'notices' ? {} : { tab: k })} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-bold ${tab === k ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300'}`}><I size={16} /> {l}</button>
          ))}
        </div>
      </PageHead>
      {tab === 'notices' ? <Notices /> : <Complaints />}
    </div>
  );
}
