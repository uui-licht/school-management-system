import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, SpinnerGap, X, Printer, Prohibit, MagnifyingGlass, Warning, Sparkle, Certificate as CertIcon } from '@phosphor-icons/react';
import { certificatesApi, CERT_TYPES, CONDUCT } from '../../../lib/api';
import { rs, localToday } from '../../../lib/financeApi';
import { CLASSES } from '../../../data/classes';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const Label = ({ children }) => <span className="mb-1 block text-xs font-bold uppercase">{children}</span>;
const personLine = (p) => (p.classLabel ? `${p.classLabel} · Adm ${p.admissionNo}` : `${p.designation} · ${p.staffNo}`);
const year = new Date().getFullYear();
const session = `${year}-${String(year + 1).slice(2)}`;

// ---------- pick one person (documents) ----------
function PersonSearch({ who, type, value, onPick }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => certificatesApi.people({ who, q, status: type === 'slc' || type === 'experience' || type === 'character' ? 'all' : 'active' })
      .then((r) => r.ok && setList(r.data)), 200);
    return () => clearTimeout(t);
  }, [who, q, type]);
  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-line p-2 dark:border-slate-700">
        <div><p className="font-bold">{value.name}</p><p className="text-xs muted">{personLine(value)}{value.status !== 'active' ? ` · ${value.status}` : ''}</p></div>
        <button type="button" onClick={() => onPick(null)} className={`${btn.ghost} px-3 py-1 text-xs`}>Change</button>
      </div>
    );
  }
  return (
    <div>
      <label className="relative block"><MagnifyingGlass size={16} className="absolute left-3 top-2.5 muted" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={who === 'staff' ? 'Search name or staff no' : 'Search name, father name or admission no'} className={`${inputCls} pl-9`} /></label>
      <ul className="mt-2 max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line dark:divide-slate-800 dark:border-slate-700">
        {list.length === 0 && <li className="p-3 text-sm muted">No one found.</li>}
        {list.map((p) => (
          <li key={p.id}><button type="button" onClick={() => onPick(p)} className="w-full p-2 text-left hover:bg-page dark:hover:bg-slate-800">
            <p className="text-sm font-bold">{p.name} <span className="font-normal muted">{p.fatherName ? `· ${p.fatherName}` : ''}</span></p>
            <p className="text-xs muted">{personLine(p)}{p.status !== 'active' ? ` · ${p.status}` : ''}</p></button></li>
        ))}
      </ul>
    </div>
  );
}

// ---------- formal document form ----------
function DocForm({ type, onClose, onIssued }) {
  const t = CERT_TYPES[type];
  const [person, setPerson] = useState(null);
  const [info, setInfo] = useState(null);
  const [d, setD] = useState({ conduct: 'Good', reason: "Parent's request", leavingDate: localToday(), duesCleared: false, session, passedClass: '', remarks: '', purpose: '', toDate: '', duties: '' });
  const [issuedOn, setIssuedOn] = useState(localToday());
  const [markLeft, setMarkLeft] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setInfo(null);
    if (!person) return;
    certificatesApi.check(t.who, person.id, type).then((r) => {
      if (!r.ok) return;
      setInfo(r.data);
      setD((x) => ({ ...x, duesCleared: r.data.dues <= 0, classStudying: person.classLabel, passedClass: person.className || '' }));
    });
  }, [person, t.who, type]);
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });

  async function issue(e) {
    e.preventDefault();
    setBusy(true);
    const r = await certificatesApi.issue({ type, personId: person.id, issuedOn, details: d, markLeft: type === 'slc' && markLeft });
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onIssued(r.data.ids);
  }
  const prevActive = info?.previous.filter((c) => c.status === 'issued') || [];
  return (
    <form onSubmit={issue} className="space-y-3">
      <div><Label>{t.who === 'staff' ? 'Staff member' : 'Student'}</Label><PersonSearch who={t.who} type={type} value={person} onPick={setPerson} /></div>
      {person && info && (
        <>
          {info.dues > 0 && <p className="flex items-center gap-2 rounded-lg bg-kpi-amber/15 p-2 text-sm font-semibold text-kpi-amber"><Warning size={18} /> Unpaid fees: {rs(info.dues)}</p>}
          {prevActive.length > 0 && <p className="rounded-lg bg-brand/10 p-2 text-sm text-brand">Already issued: {prevActive.map((c) => `${c.serial} (${fmtDate(c.issuedOn)})`).join(', ')}</p>}

          {type === 'slc' && <>
            <div className="grid grid-cols-2 gap-2">
              <label><Label>Leaving date</Label><input type="date" value={d.leavingDate} max={localToday()} onChange={set('leavingDate')} className={inputCls} /></label>
              <label><Label>Class at leaving</Label><input value={d.classStudying || ''} onChange={set('classStudying')} className={inputCls} /></label>
            </div>
            <label className="block"><Label>Reason for leaving</Label><input value={d.reason} onChange={set('reason')} list="slc-reasons" className={inputCls} />
              <datalist id="slc-reasons"><option>Parent's request</option><option>Shifted to another city</option><option>Completed school</option><option>Admission in another school</option></datalist></label>
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={d.duesCleared} onChange={(e) => setD({ ...d, duesCleared: e.target.checked })} /> All school dues cleared</label>
            {person.status === 'active' && <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={markLeft} onChange={(e) => setMarkLeft(e.target.checked)} /> Mark student as Left (removes from class lists and app sign-in)</label>}
          </>}
          {type === 'provisional' && <>
            <div className="grid grid-cols-2 gap-2">
              <label><Label>Class / exam passed</Label><input value={d.passedClass} onChange={set('passedClass')} placeholder="e.g. Class 8" className={inputCls} /></label>
              <label><Label>Session</Label><input value={d.session} onChange={set('session')} className={inputCls} /></label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label><Label>Marks obtained</Label><input type="number" min="0" value={d.marksObtained ?? ''} onChange={set('marksObtained')} className={inputCls} /></label>
              <label><Label>Total marks</Label><input type="number" min="1" value={d.totalMarks ?? ''} onChange={set('totalMarks')} className={inputCls} /></label>
              <label><Label>Grade</Label><input value={d.grade || ''} onChange={set('grade')} className={inputCls} /></label>
            </div>
          </>}
          {type === 'bonafide' && <div className="grid grid-cols-2 gap-2">
            <label><Label>Purpose (optional)</Label><input value={d.purpose} onChange={set('purpose')} placeholder="e.g. passport application" className={inputCls} /></label>
            <label><Label>Session</Label><input value={d.session} onChange={set('session')} className={inputCls} /></label>
          </div>}
          {type === 'experience' && <>
            <div className="grid grid-cols-2 gap-2">
              <label><Label>Joined</Label><input disabled value={fmtDate(person.joiningDate)} className={inputCls} /></label>
              <label><Label>Last working day (blank = till date)</Label><input type="date" value={d.toDate} min={person.joiningDate} onChange={set('toDate')} className={inputCls} /></label>
            </div>
            <label className="block"><Label>Duties (optional)</Label><input value={d.duties} onChange={set('duties')} placeholder="e.g. teaching Mathematics to classes 6–8" className={inputCls} /></label>
          </>}
          {['slc', 'character', 'experience'].includes(type) && (
            <label className="block"><Label>Conduct</Label>
              <select value={d.conduct} onChange={set('conduct')} className={inputCls}>{CONDUCT.map((c) => <option key={c}>{c}</option>)}</select></label>
          )}
          {type !== 'bonafide' && <label className="block"><Label>Remarks (optional)</Label><input value={d.remarks} onChange={set('remarks')} className={inputCls} /></label>}
          <label className="block"><Label>Issue date</Label><input type="date" value={issuedOn} max={localToday()} onChange={(e) => setIssuedOn(e.target.value)} className={`${inputCls} sm:!w-44`} /></label>
          {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
          <button disabled={busy} className={`${btn.primary} w-full justify-center`}><CertIcon size={16} /> Issue &amp; print</button>
        </>
      )}
    </form>
  );
}

// ---------- award form (many people at once) ----------
function Suggest({ type, onSuggest }) {
  const mode = CERT_TYPES[type].suggest;
  const [exams, setExams] = useState([]);
  const [f, setF] = useState({ examId: '', top: 3, minPct: 80, from: `${localToday().slice(0, 7)}-01`, to: localToday() });
  const [msg, setMsg] = useState('');
  useEffect(() => { if (mode === 'exam') certificatesApi.exams().then((r) => r.ok && setExams(r.data)); }, [mode]);
  if (!mode) return null;
  async function go() {
    const q = mode === 'exam' ? { type, examId: f.examId, top: f.top, minPct: f.minPct } : { type, from: f.from, to: f.to };
    const r = await certificatesApi.suggest(q);
    if (!r.ok) return setMsg(r.data.error);
    setMsg(r.data.length ? `${r.data.length} student(s) selected.` : 'No one qualifies.');
    onSuggest(r.data, mode === 'exam' ? '' : `${fmtDate(f.from)} – ${fmtDate(f.to)}`);
  }
  return (
    <div className="rounded-lg border border-dashed border-brand/40 bg-brand/5 p-3">
      <p className="mb-2 flex items-center gap-1 text-xs font-bold uppercase text-brand"><Sparkle size={14} /> Suggest from {mode === 'exam' ? 'exam results' : 'attendance'}</p>
      <div className="flex flex-wrap items-end gap-2">
        {mode === 'exam' ? <>
          <select value={f.examId} onChange={(e) => setF({ ...f, examId: e.target.value })} className={`${inputCls} sm:!w-48`} aria-label="Exam">
            <option value="">Choose exam</option>{exams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {type === 'merit'
            ? <label className="text-xs font-bold">Top <input type="number" min="1" max="10" value={f.top} onChange={(e) => setF({ ...f, top: e.target.value })} className={`${inputCls} !w-16`} /> per class</label>
            : <label className="text-xs font-bold">At least <input type="number" min="1" max="100" value={f.minPct} onChange={(e) => setF({ ...f, minPct: e.target.value })} className={`${inputCls} !w-20`} /> %</label>}
        </> : <>
          <input type="date" value={f.from} max={f.to} onChange={(e) => setF({ ...f, from: e.target.value })} className={`${inputCls} sm:!w-40`} aria-label="From" />
          <input type="date" value={f.to} min={f.from} max={localToday()} onChange={(e) => setF({ ...f, to: e.target.value })} className={`${inputCls} sm:!w-40`} aria-label="To" />
        </>}
        <button type="button" disabled={mode === 'exam' && !f.examId} onClick={go} className={`${btn.ghost} px-3 py-2 text-xs`}>Suggest</button>
      </div>
      {msg && <p className="mt-1 text-xs font-semibold muted">{msg}</p>}
    </div>
  );
}

const DEFAULT_REASON = {
  student_of_month: 'for being an outstanding student in conduct, studies and discipline',
  full_attendance: 'for 100% attendance without a single absence',
  punctuality: 'for being punctual and never late to school',
  sports: 'for outstanding performance in sports',
  cocurricular: 'for active participation in co-curricular activities',
  appreciation: 'in recognition of excellent effort and good behaviour',
  teacher_of_month: 'for dedication, excellent teaching and care for students',
  staff_appreciation: 'in recognition of dedicated and valuable service to the school',
};

function AwardForm({ type, onIssued }) {
  const t = CERT_TYPES[type];
  const [filter, setFilter] = useState({ className: '', q: '' });
  const [list, setList] = useState([]);
  const [picked, setPicked] = useState(new Map()); // id -> person (with optional suggestedReason)
  const [f, setF] = useState({ title: t.label, reason: DEFAULT_REASON[type] || '', period: '', issuedOn: localToday() });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const h = setTimeout(() => certificatesApi.people({ who: t.who, ...filter }).then((r) => r.ok && setList(r.data)), 200);
    return () => clearTimeout(h);
  }, [filter, t.who]);
  const toggle = (p) => setPicked((m) => { const n = new Map(m); if (n.has(p.id)) n.delete(p.id); else n.set(p.id, p); return n; });
  const allShown = list.length > 0 && list.every((p) => picked.has(p.id));
  function suggest(rows, period) {
    setPicked(new Map(rows.map((p) => [p.id, p])));
    if (period) setF((x) => ({ ...x, period }));
  }
  const ownReasons = [...picked.values()].some((p) => p.suggestedReason);
  async function issue(e) {
    e.preventDefault();
    setBusy(true);
    const reasons = Object.fromEntries([...picked.values()].filter((p) => p.suggestedReason).map((p) => [p.id, p.suggestedReason]));
    const r = await certificatesApi.issue({ type, personIds: [...picked.keys()], title: f.title, reason: f.reason || (ownReasons ? 'for excellent performance' : ''), reasons,
      issuedOn: f.issuedOn, details: { period: f.period } });
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onIssued(r.data.ids);
  }
  return (
    <form onSubmit={issue} className="space-y-3">
      <Suggest type={type} onSuggest={suggest} />
      <div className="flex flex-wrap gap-2">
        {t.who === 'student' && <select value={filter.className} onChange={(e) => setFilter({ ...filter, className: e.target.value })} className={`${inputCls} sm:!w-40`} aria-label="Class">
          <option value="">All classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select>}
        <input value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} placeholder="Search" className={`${inputCls} flex-1`} />
      </div>
      <div className="max-h-56 overflow-y-auto rounded-lg border border-line dark:border-slate-700">
        <label className="flex items-center gap-2 border-b border-line bg-page p-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
          <input type="checkbox" checked={allShown} onChange={() => setPicked((m) => { const n = new Map(m); list.forEach((p) => (allShown ? n.delete(p.id) : n.set(p.id, n.get(p.id) || p))); return n; })} />
          Select all shown ({list.length})</label>
        {list.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-2 p-2 text-sm hover:bg-page dark:hover:bg-slate-800">
            <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p)} />
            <span className="font-bold">{p.name}</span><span className="text-xs muted">{personLine(p)}</span>
          </label>
        ))}
      </div>
      {picked.size > 0 && (
        <div className="flex flex-wrap gap-1">
          {[...picked.values()].map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-bold text-brand" title={p.note || ''}>
              {p.name}{p.note ? ` (${p.note})` : ''}<button type="button" onClick={() => toggle(p)} aria-label={`Remove ${p.name}`}><X size={12} /></button></span>
          ))}
        </div>
      )}
      <label className="block"><Label>Title on certificate</Label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} /></label>
      <label className="block"><Label>Awarded {ownReasons ? '(students suggested from results get their own position/percentage line)' : 'for'}</Label>
        <textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. for securing 1st position in the Annual Exam" className={`${inputCls} resize-y`} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label><Label>Period (optional)</Label><input value={f.period} onChange={(e) => setF({ ...f, period: e.target.value })} placeholder="e.g. November 2026" className={inputCls} /></label>
        <label><Label>Issue date</Label><input type="date" value={f.issuedOn} max={localToday()} onChange={(e) => setF({ ...f, issuedOn: e.target.value })} className={inputCls} /></label>
      </div>
      {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
      <button disabled={busy || picked.size === 0 || (!f.reason.trim() && !ownReasons)} className={`${btn.primary} w-full justify-center`}>
        <CertIcon size={16} /> Issue {picked.size || ''} certificate{picked.size === 1 ? '' : 's'} &amp; print</button>
    </form>
  );
}

// ---------- page (one per menu item) ----------
export default function Certificates({ type }) {
  const t = CERT_TYPES[type];
  const nav = useNavigate();
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [sel, setSel] = useState(new Set());
  const [msg, setMsg] = useState('');
  const load = useCallback(() => certificatesApi.list({ type, q }).then((r) => (r.ok ? setItems(r.data) : setMsg(r.data.error))), [type, q]);
  useEffect(() => { const h = setTimeout(load, 200); return () => clearTimeout(h); }, [load]);
  useEffect(() => { setSel(new Set()); setIssuing(false); }, [type]);
  const print = (ids) => nav(`/erp/certificates/print?ids=${ids.join(',')}`);
  async function cancel(c) {
    const why = window.prompt(`Cancel ${c.serial} for ${c.subject.name}? Give a reason:`);
    if (!why) return;
    const r = await certificatesApi.cancel(c.id, why);
    if (!r.ok) return setMsg(r.data.error);
    load();
  }
  const issuedCount = useMemo(() => items?.filter((c) => c.status === 'issued').length ?? 0, [items]);
  if (!t) return null;

  return (
    <div>
      <PageHead group="Certificates" title={t.label}>
        {sel.size > 0 && <button onClick={() => print([...sel])} className={btn.ghost}><Printer size={16} /> Print {sel.size} selected</button>}
        <button onClick={() => setIssuing(true)} className={btn.primary}><Plus size={16} /> Issue {t.kind === 'award' ? 'certificates' : 'certificate'}</button>
      </PageHead>
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <label className="relative flex-1"><MagnifyingGlass size={16} className="absolute left-3 top-2.5 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or admission / staff no" className={`${inputCls} pl-9`} /></label>
        <p className="text-sm muted">{issuedCount} issued</p>
      </div>
      {msg && <p className="mb-3 text-sm font-semibold text-kpi-red">{msg}</p>}
      {!items ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
              <th className="w-8 p-3"><input type="checkbox" aria-label="Select all" checked={items.length > 0 && items.every((c) => sel.has(c.id))}
                onChange={(e) => setSel(e.target.checked ? new Set(items.map((c) => c.id)) : new Set())} /></th>
              <th className="p-3">No.</th><th className="p-3">{t.who === 'staff' ? 'Staff member' : 'Student'}</th><th className="p-3">Details</th><th className="p-3">Issued</th><th className="p-3" />
            </tr></thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {items.length === 0 && <tr><td colSpan={6} className="p-6 text-center muted">None issued yet.</td></tr>}
              {items.map((c) => (
                <tr key={c.id} className={c.status === 'cancelled' ? 'opacity-60' : ''}>
                  <td className="p-3"><input type="checkbox" aria-label={`Select ${c.serial}`} checked={sel.has(c.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} /></td>
                  <td className="whitespace-nowrap p-3 font-mono text-xs font-bold">{c.serial}</td>
                  <td className="p-3"><p className="font-bold">{c.subject.name}</p><p className="text-xs muted">{personLine(c.subject)}</p></td>
                  <td className="max-w-xs p-3 text-xs">
                    {c.status === 'cancelled' ? <span className="font-bold text-kpi-red">Cancelled: {c.cancelReason}</span>
                      : c.kind === 'award' ? <span>{c.reason}{c.details.period ? ` · ${c.details.period}` : ''}</span>
                      : <span>{[c.details.leavingDate && `Left ${fmtDate(c.details.leavingDate)}`, c.details.conduct, c.details.passedClass, c.details.purpose].filter(Boolean).join(' · ') || '—'}</span>}
                  </td>
                  <td className="whitespace-nowrap p-3 text-xs">{fmtDate(c.issuedOn)}<br /><span className="muted">{c.issuedBy}</span></td>
                  <td className="whitespace-nowrap p-3 text-right">
                    <button onClick={() => print([c.id])} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label={`Print ${c.serial}`}><Printer size={16} /></button>
                    {c.canCancel && (
                      <button onClick={() => cancel(c)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label={`Cancel ${c.serial}`}><Prohibit size={16} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {issuing && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label={`Issue ${t.label}`}>
          <div className="card w-full max-w-xl p-5">
            <div className="mb-3 flex items-center justify-between"><h3 className="font-black">Issue {t.label}</h3><button onClick={() => setIssuing(false)} aria-label="Close"><X size={18} /></button></div>
            {t.kind === 'award' ? <AwardForm type={type} onIssued={print} /> : <DocForm type={type} onClose={() => setIssuing(false)} onIssued={print} />}
          </div>
        </div>
      )}
    </div>
  );
}
