import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, DownloadSimple, SpinnerGap } from '@phosphor-icons/react';
import { attendanceApi, STATUS } from '../../../lib/attendanceApi';
import { thisMonth, monthLabel } from '../../../lib/financeApi';
import { CLASSES, SECTIONS } from '../../../data/classes';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, btn, inputCls } from '../students/common';

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

export default function AttendanceRegister() {
  const me = useCurrentSchool();
  const [f, setF] = useState({ className: '', section: '', month: thisMonth() });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!f.className) { setData(null); return; }
    setLoading(true);
    attendanceApi.register(f).then((r) => { setLoading(false); setError(r.ok ? '' : r.data.error); setData(r.ok ? r.data : null); });
  }, [f]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const dayNums = data ? Array.from({ length: data.days }, (_, i) => i + 1) : [];
  const isSunday = (d) => new Date(`${data.month}-${String(d).padStart(2, '0')}T00:00:00`).getDay() === 0;

  function exportCsv() {
    const head = ['Roll', 'Admission No', 'Name', ...dayNums.map(String), 'Present', 'Late', 'Absent', 'Leave', '%'];
    const lines = data.students.map((s) => [s.rollNo, s.admissionNo, s.name, ...dayNums.map((d) => (s.days[d] ? STATUS[s.days[d]].short : '')),
      s.totals.present, s.totals.late, s.totals.absent, s.totals.leave, s.totals.percent ?? ''].map(csvCell).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', [head.map(csvCell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `attendance-${f.className.replace(/\s+/g, '')}${f.section ? `-${f.section}` : ''}-${f.month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="mx-auto max-w-[1500px]">
      <PageHead group="Attendance" title="Attendance Register">
        {data?.students.length > 0 && (
          <>
            <button onClick={exportCsv} className={btn.ghost}><DownloadSimple size={16} /> Export CSV</button>
            <button onClick={() => window.print()} className={btn.ghost}><Printer size={16} /> Print</button>
          </>
        )}
      </PageHead>
      <div className="card mb-4 grid gap-3 p-3 sm:grid-cols-3">
        <select value={f.className} onChange={set('className')} className={inputCls} aria-label="Class">
          <option value="">Select class</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={set('section')} className={inputCls} aria-label="Section">
          <option value="">All sections</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input type="month" value={f.month} onChange={(e) => setF((x) => ({ ...x, month: e.target.value || thisMonth() }))} className={inputCls} aria-label="Month" />
      </div>

      {error && <p className="mb-3 text-sm font-semibold text-kpi-red">{error}</p>}
      {!f.className ? (
        <p className="card p-10 text-center text-sm muted">Select a class to see its monthly register.</p>
      ) : loading || !data ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : data.students.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No active students in this class.</p>
      ) : (
        <div className="print-area card overflow-x-auto p-3">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
            <p className="font-black">{me.schoolName} · {f.className}{f.section ? ` – ${f.section}` : ''} · {monthLabel(f.month)}</p>
            <p className="text-xs muted">
              {data.markedDays.length} day(s) marked ·{' '}
              {Object.entries(STATUS).map(([k, v]) => <span key={k} className="mr-2"><b className={v.text}>{v.short}</b> {v.label}</span>)}
            </p>
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="muted">
                <th className="sticky left-0 bg-white px-2 py-2 text-left dark:bg-slate-900">Student</th>
                {dayNums.map((d) => (
                  <th key={d} className={`w-7 px-0.5 py-2 text-center font-semibold ${isSunday(d) ? 'bg-slate-100 dark:bg-slate-800' : ''}`}>{d}</th>
                ))}
                {['P', 'L', 'A', 'Lv', '%'].map((h) => <th key={h} className="px-1.5 py-2 text-center">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.students.map((s) => (
                <tr key={s.id} className="border-t border-line dark:border-slate-800">
                  <td className="sticky left-0 whitespace-nowrap bg-white px-2 py-1.5 dark:bg-slate-900">
                    <Link to={`/erp/students/${s.id}`} className="font-semibold hover:text-brand">{s.name}</Link>
                    <span className="ml-1 muted">{s.rollNo ? `#${s.rollNo}` : ''}</span>
                  </td>
                  {dayNums.map((d) => {
                    const st = s.days[d];
                    return (
                      <td key={d} className={`text-center font-black ${isSunday(d) ? 'bg-slate-100 dark:bg-slate-800' : ''} ${st ? STATUS[st].text : ''}`}>
                        {st ? STATUS[st].short : ''}
                      </td>
                    );
                  })}
                  <td className="px-1.5 text-center font-bold">{s.totals.present}</td>
                  <td className="px-1.5 text-center">{s.totals.late}</td>
                  <td className="px-1.5 text-center text-kpi-red">{s.totals.absent}</td>
                  <td className="px-1.5 text-center">{s.totals.leave}</td>
                  <td className={`px-1.5 text-center font-black ${s.totals.percent !== null && s.totals.percent < 75 ? 'text-kpi-red' : ''}`}>
                    {s.totals.percent ?? '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 px-1 text-[11px] muted">% = (present + late) ÷ days attendance was taken for this class. Below 75% is shown in red. Sundays are shaded.</p>
        </div>
      )}
    </div>
  );
}
