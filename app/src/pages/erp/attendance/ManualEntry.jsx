import { useEffect, useMemo, useState } from 'react';
import { CheckCircle, SpinnerGap, FloppyDisk, Checks, QrCode } from '@phosphor-icons/react';
import { attendanceApi, STATUS } from '../../../lib/attendanceApi';
import { localToday } from '../../../lib/financeApi';
import { CLASSES, SECTIONS } from '../../../data/classes';
import { PageHead, StudentAvatar, btn, inputCls } from '../students/common';

export default function ManualEntry() {
  const [f, setF] = useState({ className: '', section: '', date: localToday() });
  const [data, setData] = useState(null);
  const [marks, setMarks] = useState({});      // studentId -> status
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setMsg(null);
    if (!f.className) { setData(null); return; }
    setLoading(true);
    attendanceApi.loadClass(f).then((r) => {
      setLoading(false);
      if (!r.ok) { setData(null); return setMsg({ ok: false, text: r.data.error }); }
      setData(r.data);
      // Students with an approved leave request start as "Leave" (unless already marked).
      const prefilled = r.data.students.some((s) => !s.status && s.onLeave);
      setMarks(Object.fromEntries(r.data.students.map((s) => [s.id, s.status ?? (s.onLeave ? 'leave' : null)])));
      setDirty(prefilled);
    });
  }, [f]);

  const set = (k) => (e) => {
    if (dirty && !confirm('Discard unsaved attendance?')) return;
    setF((x) => ({ ...x, [k]: e.target.value }));
  };
  const mark = (id, st) => { setMarks((m) => ({ ...m, [id]: st })); setDirty(true); };
  // "All present" keeps students who are on approved leave as Leave.
  const markAll = (st) => { setMarks(Object.fromEntries((data?.students || []).map((s) => [s.id, s.onLeave ? 'leave' : st]))); setDirty(true); };

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, leave: 0, none: 0 };
    for (const s of data?.students || []) c[marks[s.id] || 'none']++;
    return c;
  }, [marks, data]);

  async function save() {
    setMsg(null);
    if (counts.none) return setMsg({ ok: false, text: `${counts.none} student(s) not marked yet.` });
    setBusy(true);
    const r = await attendanceApi.saveClass(f.date, data.students.map((s) => ({ studentId: s.id, status: marks[s.id] })));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setDirty(false);
    setData((d) => ({ ...d, saved: true }));
    setMsg({ ok: true, text: `Attendance saved for ${r.data.saved} student(s).` });
  }

  const future = f.date > localToday();

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead group="Attendance" title="Manual Entry" />
      <div className="card mb-4 grid gap-3 p-3 sm:grid-cols-3">
        <select value={f.className} onChange={set('className')} className={inputCls} aria-label="Class">
          <option value="">Select class</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={set('section')} className={inputCls} aria-label="Section">
          <option value="">All sections</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input type="date" max={localToday()} value={f.date} onChange={set('date')} className={inputCls} aria-label="Date" />
      </div>

      {!f.className ? (
        <p className="card p-10 text-center text-sm muted">Select a class to mark attendance.</p>
      ) : loading || !data ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : data.students.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No active students in this class.</p>
      ) : (
        <div className="card">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 dark:border-slate-800">
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {Object.entries(STATUS).map(([k, v]) => <span key={k} className={`rounded-full px-2.5 py-1 ${v.on}`}>{v.label}: {counts[k]}</span>)}
              {counts.none > 0 && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">Not marked: {counts.none}</span>}
            </div>
            <span className="ml-auto text-xs muted">{data.saved && !dirty ? 'Saved' : dirty ? 'Unsaved changes' : 'Not saved yet'}</span>
            <button onClick={() => markAll('present')} className={btn.ghost}><Checks size={16} /> All present</button>
          </div>
          <ul className="divide-y divide-line dark:divide-slate-800">
            {data.students.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <span className="w-8 text-xs muted">{s.rollNo || '—'}</span>
                <StudentAvatar s={s} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="truncate text-xs muted">{s.admissionNo}{s.section ? ` · Sec ${s.section}` : ''}{s.method === 'qr' ? ' · scanned' : ''}{s.onLeave ? ' · on approved leave' : ''}</p>
                </div>
                <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${s.name}`}>
                  {Object.entries(STATUS).map(([k, v]) => (
                    <button
                      key={k}
                      role="radio"
                      aria-checked={marks[s.id] === k}
                      title={v.label}
                      onClick={() => mark(s.id, k)}
                      className={`h-9 min-w-9 rounded-lg px-2 text-xs font-black ${marks[s.id] === k ? v.on : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}
                    >
                      {v.short}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 dark:border-slate-800">
            {msg ? (
              <p className={`flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>
            ) : <span className="text-xs muted"><QrCode size={14} className="mr-1 inline" />Students scanned at the gate are already marked present.</span>}
            <button onClick={save} disabled={busy || future || !dirty} className={btn.primary}>
              {busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save Attendance
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
