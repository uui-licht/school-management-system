import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, SpinnerGap, FloppyDisk, Checks, Printer, GearSix } from '@phosphor-icons/react';
import { staffApi } from '../../../lib/staffApi';
import { STATUS } from '../../../lib/attendanceApi';
import { localToday, thisMonth, monthLabel } from '../../../lib/financeApi';
import { getSession } from '../../../lib/api';
import { PageHead, btn, inputCls } from '../students/common';
import { StaffAvatar } from './StaffRegister';

function DailyStaff({ date, setDate }) {
  const [data, setData] = useState(null);
  const [marks, setMarks] = useState({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    setData(null); setMsg(null);
    staffApi.attendance(date).then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.data.error });
      setData(r.data);
      setMarks(Object.fromEntries(r.data.staff.map((s) => [s.id, s.mark])));
      setDirty(false);
    });
  }, [date]);

  const counts = useMemo(() => {
    const c = { present: 0, absent: 0, late: 0, leave: 0, none: 0 };
    for (const s of data?.staff || []) c[marks[s.id] || 'none']++;
    return c;
  }, [marks, data]);

  const mark = (id, st) => { setMarks((m) => ({ ...m, [id]: st })); setDirty(true); };

  async function save() {
    setMsg(null);
    if (counts.none) return setMsg({ ok: false, text: `${counts.none} staff member(s) not marked yet.` });
    setBusy(true);
    const r = await staffApi.saveAttendance(date, data.staff.map((s) => ({ staffId: s.id, status: marks[s.id] })));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setDirty(false);
    setMsg({ ok: true, text: `Saved for ${r.data.saved} staff member(s).` });
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="date" max={localToday()} value={date} onChange={(e) => { if (!dirty || confirm('Discard unsaved attendance?')) setDate(e.target.value); }} className={`${inputCls} sm:!w-44`} aria-label="Date" />
        {data?.settings?.selfCheckIn && <span className="text-xs muted">Self check-in is on: staff check in from their home page (Late after {data.settings.startTime} + {data.settings.graceMinutes} min).</span>}
      </div>
      {!data ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : data.staff.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No active staff yet. <Link to="/erp/hr_staff" className="font-bold text-brand">Add staff</Link></p>
      ) : (
        <div className="card">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 dark:border-slate-800">
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {Object.entries(STATUS).map(([k, v]) => <span key={k} className={`rounded-full px-2.5 py-1 ${v.on}`}>{v.label}: {counts[k]}</span>)}
              {counts.none > 0 && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">Not marked: {counts.none}</span>}
            </div>
            <span className="ml-auto text-xs muted">{dirty ? 'Unsaved changes' : data.saved ? 'Saved' : 'Not saved yet'}</span>
            <button onClick={() => { setMarks(Object.fromEntries(data.staff.map((s) => [s.id, 'present']))); setDirty(true); }} className={btn.ghost}><Checks size={16} /> All present</button>
          </div>
          <ul className="divide-y divide-line dark:divide-slate-800">
            {data.staff.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <StaffAvatar s={s} size={34} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.name}</p><p className="truncate text-xs muted">{s.designation} · {s.staffNo}{s.checkIn ? ` · in ${s.checkIn}` : ''}{s.checkOut ? ` · out ${s.checkOut}` : ''}{s.method === 'self' ? ' (self)' : ''}</p></div>
                <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${s.name}`}>
                  {Object.entries(STATUS).map(([k, v]) => (
                    <button key={k} role="radio" aria-checked={marks[s.id] === k} title={v.label} onClick={() => mark(s.id, k)}
                      className={`h-9 min-w-9 rounded-lg px-2 text-xs font-black ${marks[s.id] === k ? v.on : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}>
                      {v.short}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 dark:border-slate-800">
            {msg ? <p className={`flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>
              : <span className="text-xs muted">Absences can be deducted from salary when payroll is generated.</span>}
            <button onClick={save} disabled={busy || !dirty} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save Attendance</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Register() {
  const [month, setMonth] = useState(thisMonth());
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); staffApi.attendanceRegister(month).then((r) => setD(r.ok ? r.data : { staff: [], days: 0 })); }, [month]);
  const days = Array.from({ length: d?.days || 0 }, (_, i) => i + 1);
  return (
    <div>
      <style>{'@media print { @page { size: A4 landscape; margin: 8mm; } }'}</style>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} className={`${inputCls} sm:!w-44`} aria-label="Month" />
        <button onClick={() => window.print()} disabled={!d?.staff.length} className={btn.ghost}><Printer size={16} /> Print</button>
      </div>
      {!d ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
        <div className="print-area card overflow-x-auto">
          <p className="hidden p-2 text-center font-black print:block">Staff Attendance Register · {monthLabel(month)}</p>
          <table className="w-full text-xs">
            <thead><tr className="border-b border-line dark:border-slate-800">
              <th className="sticky left-0 bg-white p-2 text-left dark:bg-slate-900">Staff</th>
              {days.map((n) => <th key={n} className="w-7 p-1 text-center font-bold muted">{n}</th>)}
              {['P', 'A', 'L', 'Lv'].map((h) => <th key={h} className="p-1 text-center">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {d.staff.length === 0 && <tr><td colSpan={days.length + 5} className="p-6 text-center muted">No active staff.</td></tr>}
              {d.staff.map((s) => (
                <tr key={s.id}>
                  <td className="sticky left-0 whitespace-nowrap bg-white p-2 dark:bg-slate-900"><p className="font-bold">{s.name}</p><p className="muted">{s.designation}</p></td>
                  {days.map((n) => {
                    const x = s.days[n];
                    const st = x && STATUS[x.status];
                    return (
                      <td key={n} className="p-0.5 text-center" title={x ? `${st.label}${x.checkIn ? ` · in ${x.checkIn}` : ''}${x.checkOut ? ` · out ${x.checkOut}` : ''}` : ''}>
                        {st ? <span className={`inline-block w-6 rounded py-0.5 text-[10px] font-black ${st.on}`}>{st.short}</span> : <span className="muted">·</span>}
                      </td>
                    );
                  })}
                  <td className="p-1 text-center font-black text-kpi-green">{s.totals.present}</td>
                  <td className="p-1 text-center font-black text-kpi-red">{s.totals.absent}</td>
                  <td className="p-1 text-center font-black text-[#B7791F]">{s.totals.late}</td>
                  <td className="p-1 text-center font-black text-kpi-blue">{s.totals.leave}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Settings() {
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { staffApi.attendance(localToday()).then((r) => r.ok && setF(r.data.settings)); }, []);
  async function save(e) {
    e.preventDefault();
    const r = await staffApi.saveAttendanceSettings({ ...f, graceMinutes: Number(f.graceMinutes) });
    setMsg(r.ok ? { ok: true, text: 'Saved.' } : { ok: false, text: r.data.error });
    if (r.ok) setF(r.data);
  }
  if (!f) return <SpinnerGap size={22} className="animate-spin text-brand" />;
  return (
    <form onSubmit={save} className="card max-w-xl space-y-3 p-5">
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1" checked={f.selfCheckIn} onChange={(e) => setF({ ...f, selfCheckIn: e.target.checked })} />
        <span><b>Let staff check in and out themselves</b><br />
          <span className="muted">Teachers and staff with an app login get Check in / Check out buttons on their home page. The time is recorded, and arriving after the start time + grace marks them Late. The office can still change any mark.</span></span>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label><span className="mb-1 block text-xs font-bold uppercase">School start time</span><input type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} className={inputCls} /></label>
        <label><span className="mb-1 block text-xs font-bold uppercase">Grace (minutes)</span><input type="number" min="0" max="120" value={f.graceMinutes} onChange={(e) => setF({ ...f, graceMinutes: e.target.value })} className={inputCls} /></label>
      </div>
      <p className="text-xs muted">Self check-in cannot confirm that a person is actually at school. Turn it on only if you trust staff to use it honestly; otherwise keep marking attendance on the Daily tab.</p>
      {msg && <p className={`text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      <button className={btn.primary}><FloppyDisk size={16} /> Save settings</button>
    </form>
  );
}

export default function StaffAttendance() {
  const [tab, setTab] = useState('daily');
  const [date, setDate] = useState(localToday());
  const principal = getSession()?.role === 'principal';
  const tabs = [['daily', 'Daily'], ['register', 'Monthly register'], ...(principal ? [['settings', 'Check-in settings']] : [])];
  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Attendance" title="Staff Attendance">
        <div className="flex rounded-lg bg-white p-1 shadow-card dark:bg-slate-900">
          {tabs.map(([k, v]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-bold ${tab === k ? 'bg-brand text-white' : 'muted'}`}>
              {k === 'settings' && <GearSix size={14} />}{v}
            </button>
          ))}
        </div>
      </PageHead>
      {tab === 'daily' && <DailyStaff date={date} setDate={setDate} />}
      {tab === 'register' && <Register />}
      {tab === 'settings' && <Settings />}
    </div>
  );
}
