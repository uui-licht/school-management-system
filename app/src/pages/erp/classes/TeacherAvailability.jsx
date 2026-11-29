import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SpinnerGap, CheckCircle, Clock } from '@phosphor-icons/react';
import { classesApi, todayDay } from '../../../lib/classesApi';
import { PageHead, inputCls } from '../students/common';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Who is free in a given period (for substitutions), plus any teacher's weekly timetable. */
export default function TeacherAvailability() {
  const [periods, setPeriods] = useState(null);
  const [day, setDay] = useState(todayDay());
  const [idx, setIdx] = useState('');
  const [list, setList] = useState(null);
  const [teacherId, setTeacherId] = useState('');
  const [week, setWeek] = useState(null);

  useEffect(() => {
    classesApi.periods().then((r) => {
      const ps = r.ok ? r.data.periods.filter((p) => !p.isBreak) : [];
      setPeriods(ps);
      // default to the period happening now, else the first
      const now = new Date().toTimeString().slice(0, 5);
      setIdx(String((ps.find((p) => p.start <= now && now < p.end) || ps[0])?.idx || ''));
    });
  }, []);
  useEffect(() => {
    if (!idx) return;
    setList(null);
    classesApi.availability(day, idx).then((r) => setList(r.ok ? r.data : []));
  }, [day, idx]);
  useEffect(() => {
    if (!teacherId) { setWeek(null); return; }
    classesApi.teacher(teacherId).then((r) => setWeek(r.ok ? r.data : null));
  }, [teacherId]);

  if (periods && periods.length === 0) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHead group="Classes" title="Teacher Availability" />
        <p className="card p-10 text-center text-sm muted"><Clock size={28} className="mx-auto mb-2 text-brand" />Set up the bell schedule in <Link to="/erp/classes_timetable" className="font-bold text-brand">Timetable</Link> first.</p>
      </div>
    );
  }
  const free = (list || []).filter((t) => !t.busy);
  const busy = (list || []).filter((t) => t.busy);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHead group="Classes" title="Teacher Availability">
        <select value={day} onChange={(e) => setDay(Number(e.target.value))} className={`${inputCls} sm:!w-40`} aria-label="Day">
          {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
        </select>
        <select value={idx} onChange={(e) => setIdx(e.target.value)} className={`${inputCls} sm:!w-52`} aria-label="Period">
          {(periods || []).map((p) => <option key={p.idx} value={p.idx}>{p.label} ({p.start}–{p.end})</option>)}
        </select>
      </PageHead>

      {!list ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : list.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No active teachers. <Link to="/erp/teachers_add" className="font-bold text-brand">Add a teacher</Link></p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="card">
            <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 font-black text-kpi-green dark:border-slate-800"><CheckCircle size={18} weight="fill" /> Free ({free.length})</h2>
            {free.length === 0 ? <p className="p-6 text-center text-sm muted">Every teacher is busy.</p> : (
              <ul className="divide-y divide-line dark:divide-slate-800">
                {free.map((t) => (
                  <li key={t.id}><button onClick={() => setTeacherId(String(t.id))} className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <p className="font-semibold">{t.name}</p><p className="text-xs muted">{t.subjects || t.staffNo}</p></button></li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2 className="border-b border-line px-4 py-3 font-black dark:border-slate-800">Teaching ({busy.length})</h2>
            {busy.length === 0 ? <p className="p-6 text-center text-sm muted">Nobody is teaching in this period.</p> : (
              <ul className="divide-y divide-line dark:divide-slate-800">
                {busy.map((t) => (
                  <li key={t.id}><button onClick={() => setTeacherId(String(t.id))} className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <span className="font-semibold">{t.name}</span><span className="text-xs muted">{t.busy.className} · {t.busy.subject}</span></button></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-black">Teacher's weekly timetable</h2>
          <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={`${inputCls} sm:!w-60`} aria-label="Teacher">
            <option value="">Select teacher</option>{(list || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        {!week ? <p className="text-sm muted">Select a teacher (or click a name above).</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-separate border-spacing-1 text-xs">
              <thead><tr><th className="p-1 text-left muted">Day</th>{week.periods.map((p) => <th key={p.idx} className="p-1">{p.label}<p className="font-normal muted">{p.start}</p></th>)}</tr></thead>
              <tbody>
                {week.days.map((d, di) => (
                  <tr key={d}>
                    <td className="p-1 font-bold">{d.slice(0, 3)}</td>
                    {week.periods.map((p) => {
                      if (p.isBreak) return <td key={p.idx} className="rounded bg-slate-100 dark:bg-slate-800" />;
                      const e = week.entries.find((x) => x.day === di + 1 && x.periodIdx === p.idx);
                      return <td key={p.idx} className={`h-11 rounded p-1 ${e ? 'bg-brand/10' : 'bg-[#DFF5E6] dark:bg-emerald-900/30'}`}>
                        {e ? <><p className="truncate font-bold">{e.className}</p><p className="truncate muted">{e.subject}</p></> : <span className="text-[10px] font-bold uppercase text-kpi-green">Free</span>}
                      </td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
