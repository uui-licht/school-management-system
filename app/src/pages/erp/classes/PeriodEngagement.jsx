import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SpinnerGap, Printer } from '@phosphor-icons/react';
import { classesApi } from '../../../lib/classesApi';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, btn } from '../students/common';

/** Period Engagement: each teacher's weekly teaching load from the timetable. */
export default function PeriodEngagement() {
  const me = useCurrentSchool();
  const [data, setData] = useState(null);
  useEffect(() => { classesApi.engagement().then((r) => setData(r.ok ? r.data : null)); }, []);

  if (!data) return <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>;
  const max = Math.max(1, ...data.teachers.map((t) => t.total));
  const capacity = data.periodsPerDay * data.days.length;

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group="Classes" title="Period Engagement">
        {data.teachers.length > 0 && <button onClick={() => window.print()} className={btn.ghost}><Printer size={16} /> Print</button>}
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">
        Teaching periods per week from the timetable. "Planned" is the total of periods per week assigned to the teacher in class subjects.
        {data.periodsPerDay ? ` The school day has ${data.periodsPerDay} teaching periods (${capacity} a week).` : ''}
      </p>
      {data.teachers.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No active teachers. <Link to="/erp/teachers_add" className="font-bold text-brand">Add a teacher</Link></p>
      ) : (
        <div className="print-area card overflow-x-auto p-3">
          <p className="mb-2 px-1 font-black">{me.schoolName} · Teacher Period Engagement</p>
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide muted">
                <th className="px-3 py-2">Teacher</th>
                {data.days.map((d) => <th key={d} className="px-2 py-2 text-center">{d.slice(0, 3)}</th>)}
                <th className="px-3 py-2 text-center">Total</th><th className="px-3 py-2 text-center">Planned</th><th className="px-3 py-2 text-center">Free</th><th className="px-3 py-2">Load</th>
              </tr>
            </thead>
            <tbody>
              {data.teachers.map((t) => (
                <tr key={t.id} className="border-t border-line dark:border-slate-800">
                  <td className="px-3 py-2"><Link to={`/erp/staff/${t.id}`} className="font-bold hover:text-brand">{t.name}</Link>
                    <p className="text-xs muted">{t.designation}{t.classTeacherOf ? ` · Class teacher of ${t.classTeacherOf}` : ''}</p></td>
                  {t.perDay.map((n, i) => <td key={i} className={`px-2 py-2 text-center ${n === 0 ? 'muted' : ''}`}>{n}</td>)}
                  <td className="px-3 py-2 text-center font-black">{t.total}</td>
                  <td className={`px-3 py-2 text-center ${t.planned && t.total < t.planned ? 'font-bold text-[#B7791F]' : ''}`}>{t.planned}</td>
                  <td className="px-3 py-2 text-center">{data.periodsPerDay ? t.free : '—'}</td>
                  <td className="w-40 px-3 py-2"><div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-2 rounded-full bg-brand" style={{ width: `${(t.total / max) * 100}%` }} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 px-1 text-[11px] muted">Amber "Planned" means fewer periods are scheduled than planned.</p>
        </div>
      )}
    </div>
  );
}
