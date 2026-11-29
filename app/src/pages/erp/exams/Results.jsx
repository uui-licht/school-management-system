import { Fragment, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, SpinnerGap, Printer, DownloadSimple, Trophy, IdentificationCard, Table } from '@phosphor-icons/react';
import { examsApi } from '../../../lib/examsApi';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, btn, fmtDate } from '../students/common';

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
const ordinal = (n) => (n ? `${n}${['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th'}` : '—');
const resultTone = { pass: 'text-kpi-green', fail: 'text-kpi-red', incomplete: 'text-[#B7791F]' };

/** One student's printable result card. */
function ResultCard({ row, data, schoolName }) {
  return (
    <div className="avoid-break mx-auto mb-6 max-w-2xl rounded-xl border-2 border-slate-300 bg-white p-6 text-slate-900">
      <div className="border-b border-slate-200 pb-3 text-center">
        <p className="text-2xl font-black uppercase italic">{schoolName}</p>
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Result Card · {data.exam.name}</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
        {[['Name', row.student.name], ["Father's Name", row.student.fatherName], ['Class', data.class.label], ['Adm. No', row.student.admissionNo],
          ['Roll No', row.student.rollNo || '—'], ['Exam dates', data.exam.startDate ? `${fmtDate(data.exam.startDate)}${data.exam.endDate ? ` – ${fmtDate(data.exam.endDate)}` : ''}` : '—']].map(([k, v]) => (
          <Fragment key={k}><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></Fragment>
        ))}
      </dl>
      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr className="bg-slate-100 text-left text-xs uppercase"><th className="border border-slate-300 px-2 py-1">Subject</th><th className="border border-slate-300 px-2 py-1 text-center">Total</th>
            <th className="border border-slate-300 px-2 py-1 text-center">Pass</th><th className="border border-slate-300 px-2 py-1 text-center">Obtained</th><th className="border border-slate-300 px-2 py-1 text-center">Grade</th><th className="border border-slate-300 px-2 py-1 text-center">Status</th></tr>
        </thead>
        <tbody>
          {row.subjects.map((s) => (
            <tr key={s.paperId}>
              <td className="border border-slate-300 px-2 py-1">{s.subject}</td>
              <td className="border border-slate-300 px-2 py-1 text-center">{s.total}</td>
              <td className="border border-slate-300 px-2 py-1 text-center">{s.pass}</td>
              <td className="border border-slate-300 px-2 py-1 text-center font-bold">{s.absent ? 'Absent' : s.obtained ?? '—'}</td>
              <td className="border border-slate-300 px-2 py-1 text-center">{s.grade || '—'}</td>
              <td className={`border border-slate-300 px-2 py-1 text-center text-xs font-bold uppercase ${s.status === 'pass' ? 'text-green-700' : s.status === 'fail' ? 'text-red-700' : ''}`}>{s.status === 'missing' ? 'Pending' : s.status}</td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-black">
            <td className="border border-slate-300 px-2 py-1">Total</td><td className="border border-slate-300 px-2 py-1 text-center">{row.total}</td><td className="border border-slate-300" />
            <td className="border border-slate-300 px-2 py-1 text-center">{row.obtained}</td><td className="border border-slate-300 px-2 py-1 text-center">{row.grade || '—'}</td><td className="border border-slate-300" />
          </tr>
        </tbody>
      </table>
      <div className="mt-4 grid grid-cols-4 gap-2 text-center text-sm">
        {[['Percentage', `${row.percentage}%`], ['Grade', row.grade || '—'], ['Position', ordinal(row.position)], ['Result', row.result === 'incomplete' ? 'Pending' : row.result.toUpperCase()]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-slate-100 p-2"><p className="text-[10px] uppercase text-slate-500">{k}</p><p className="text-lg font-black">{v}</p></div>
        ))}
      </div>
      {row.remark && <p className="mt-3 text-sm"><span className="text-slate-500">Remarks:</span> <b>{row.remark}</b></p>}
      <div className="mt-10 flex justify-between text-xs text-slate-500"><span>______________<br />Class Teacher</span><span>______________<br />Parent</span><span className="text-right">______________<br />Principal</span></div>
    </div>
  );
}

export default function Results() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const classId = params.get('classId');
  const me = useCurrentSchool();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState('sheet'); // sheet | cards
  const [only, setOnly] = useState(null);    // print a single card

  useEffect(() => { examsApi.results(id, classId).then((r) => (r.ok ? setData(r.data) : setError(r.data.error))); }, [id, classId]);

  function exportCsv() {
    const head = ['Position', 'Roll', 'Adm No', 'Name', ...data.papers.map((p) => `${p.subject} (${p.total})`), 'Obtained', 'Total', '%', 'Grade', 'Result'];
    const lines = data.rows.map((r) => [r.position ?? '', r.student.rollNo, r.student.admissionNo, r.student.name,
      ...r.subjects.map((s) => (s.absent ? 'Abs' : s.obtained ?? '')), r.obtained, r.total, r.percentage, r.grade ?? '', r.result].map(csvCell).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', [head.map(csvCell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `result-${data.exam.name}-${data.class.label}.csv`.replace(/[^\w.-]+/g, '-');
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function printCard(row) { setOnly(row.student.id); setView('cards'); setTimeout(() => { window.print(); setOnly(null); }, 100); }

  if (error) return <p className="text-sm font-semibold text-kpi-red">{error}</p>;
  if (!data) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;
  const s = data.summary;
  const sorted = [...data.rows].sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9) || a.student.name.localeCompare(b.student.name));

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group={`Exams & Results · ${data.exam.name}`} title={`${data.class.label} Results`}>
        <Link to={`/erp/exams/${id}?classId=${classId}`} className={btn.ghost}><ArrowLeft size={16} /> Back</Link>
        <button onClick={() => setView(view === 'sheet' ? 'cards' : 'sheet')} className={btn.ghost}>
          {view === 'sheet' ? <><IdentificationCard size={16} /> Result cards</> : <><Table size={16} /> Result sheet</>}
        </button>
        <button onClick={exportCsv} className={btn.ghost}><DownloadSimple size={16} /> CSV</button>
        <button onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print {view === 'sheet' ? 'sheet' : 'all cards'}</button>
      </PageHead>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[['Students', s.students], ['Results complete', `${s.complete}/${s.students}`], ['Passed', s.passed], ['Failed', s.failed], ['Class average', s.average !== null ? `${s.average}%` : '—']].map(([k, v]) => (
          <div key={k} className="card p-3"><p className="text-xs muted">{k}</p><p className="text-xl font-black">{v}</p></div>
        ))}
      </div>
      {s.complete < s.students && <p className="mb-3 text-sm text-[#B7791F]">Some marks are still missing; those students show as Pending and have no position yet.</p>}

      {view === 'sheet' ? (
        <div className="print-area card overflow-x-auto p-3">
          <p className="mb-2 px-1 font-black">{me.schoolName} · {data.exam.name} · {data.class.label} · Result Sheet</p>
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide muted">
                <th className="px-2 py-2">Pos</th><th className="px-2 py-2">Student</th>
                {data.papers.map((p) => <th key={p.id} className="px-2 py-2 text-center">{p.subject}<br /><span className="font-normal">/{p.total}</span></th>)}
                <th className="px-2 py-2 text-center">Total<br /><span className="font-normal">/{data.total}</span></th><th className="px-2 py-2 text-center">%</th><th className="px-2 py-2 text-center">Grade</th><th className="px-2 py-2">Result</th><th className="no-print" />
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.student.id} className="border-t border-line dark:border-slate-800">
                  <td className="px-2 py-2 font-black">{r.position ? <span className="inline-flex items-center gap-1">{r.position <= 3 && <Trophy size={14} weight="fill" className="text-brand-gold" />}{r.position}</span> : '—'}</td>
                  <td className="px-2 py-2"><Link to={`/erp/students/${r.student.id}`} className="font-semibold hover:text-brand">{r.student.name}</Link><p className="text-xs muted">{r.student.rollNo ? `Roll ${r.student.rollNo} · ` : ''}{r.student.admissionNo}</p></td>
                  {r.subjects.map((x) => (
                    <td key={x.paperId} className={`px-2 py-2 text-center ${x.status === 'fail' ? 'font-bold text-kpi-red' : ''}`}>{x.absent ? 'Abs' : x.obtained ?? <span className="muted">–</span>}</td>
                  ))}
                  <td className="px-2 py-2 text-center font-black">{r.obtained}</td>
                  <td className="px-2 py-2 text-center">{r.percentage}</td>
                  <td className="px-2 py-2 text-center font-bold">{r.grade || '—'}</td>
                  <td className={`px-2 py-2 text-xs font-bold uppercase ${resultTone[r.result]}`}>{r.result === 'incomplete' ? 'Pending' : r.result}{r.result === 'fail' ? ` (${r.failedSubjects})` : ''}</td>
                  <td className="no-print px-2 py-2"><button onClick={() => printCard(r)} className={`${btn.ghost} px-2 py-1 text-xs`} title="Print result card"><Printer size={14} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 px-1 text-[11px] muted">Grades: {data.scale.map((g) => `${g.grade} ≥ ${g.minPct}%`).join(' · ')}. A student fails if any paper is below its pass marks or absent.</p>
        </div>
      ) : (
        <div className="print-area">
          {sorted.filter((r) => !only || r.student.id === only).map((r, i, arr) => (
            <div key={r.student.id} className={i < arr.length - 1 ? 'page-break' : ''}><ResultCard row={r} data={data} schoolName={me.schoolName} /></div>
          ))}
        </div>
      )}
    </div>
  );
}
