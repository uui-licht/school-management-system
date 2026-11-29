import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MagnifyingGlass, Plus, DownloadSimple, CaretLeft, CaretRight, SpinnerGap, Student, GenderMale, GenderFemale, UserPlus } from '@phosphor-icons/react';
import { studentsApi } from '../../../lib/studentsApi';
import { CLASSES, SECTIONS, classLabel } from '../../../data/classes';
import { PageHead, StudentAvatar, StatusPill, btn, inputCls } from './common';

const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};

export default function StudentRegister() {
  const nav = useNavigate();
  const [f, setF] = useState({ q: '', className: '', section: '', status: 'active', gender: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, limit: 25 });
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // debounce the search box
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => { setF((x) => ({ ...x, q })); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    studentsApi.list({ ...f, page, limit: 25 }).then((r) => {
      if (!live) return;
      setLoading(false);
      if (r.ok) { setData(r.data); setError(''); } else setError(r.data.error || 'Could not load students.');
    });
    return () => { live = false; };
  }, [f, page]);

  useEffect(() => { studentsApi.stats().then((r) => r.ok && setStats(r.data)); }, []);

  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  async function exportCsv() {
    const r = await studentsApi.list({ ...f, page: 1, limit: 1000 });
    if (!r.ok) return setError(r.data.error);
    const cols = [['Admission No', 'admissionNo'], ['Roll No', 'rollNo'], ['Name', 'name'], ["Father's Name", 'fatherName'], ['Gender', 'gender'],
      ['Date of Birth', 'dob'], ['Class', 'className'], ['Section', 'section'], ['Admission Date', 'admissionDate'],
      ['Guardian Phone', 'guardianPhone'], ['WhatsApp', 'whatsapp'], ['Address', 'address'], ['Status', 'status']];
    const csv = [cols.map((c) => csvCell(c[0])).join(','), ...r.data.items.map((s) => cols.map((c) => csvCell(s[c[1]])).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `students-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead title="Student Register">
        <button onClick={exportCsv} className={btn.ghost}><DownloadSimple size={16} /> Export CSV</button>
        <Link to="/erp/students_admissions" className={btn.primary}><Plus size={16} weight="bold" /> New Admission</Link>
      </PageHead>

      {/* summary */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [Student, 'Active Students', stats?.active, 'bg-kpi-blue'],
          [GenderMale, 'Boys', stats?.boys, 'bg-kpi-green'],
          [GenderFemale, 'Girls', stats?.girls, 'bg-kpi-purple'],
          [UserPlus, 'Admissions this month', stats ? stats.admissionsThisMonth.boys + stats.admissionsThisMonth.girls : undefined, 'bg-kpi-amber'],
        ].map(([I, label, v, bg]) => (
          <div key={label} className="card flex items-center gap-3 p-3">
            <span className={`grid h-10 w-10 place-items-center rounded-lg text-white ${bg}`}><I size={20} weight="fill" /></span>
            <div><p className="text-xs muted">{label}</p><p className="text-xl font-black">{v ?? '–'}</p></div>
          </div>
        ))}
      </div>

      {/* filters */}
      <div className="card mb-4 grid gap-3 p-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
        <label className="relative">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, father, admission no, phone…" className={`${inputCls} pl-9`} />
        </label>
        <select value={f.className} onChange={set('className')} className={inputCls} aria-label="Class">
          <option value="">All classes</option>
          {CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={set('section')} className={inputCls} aria-label="Section">
          <option value="">All sections</option>
          {SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={f.gender} onChange={set('gender')} className={inputCls} aria-label="Gender">
          <option value="">Boys & girls</option>
          <option value="male">Boys</option>
          <option value="female">Girls</option>
        </select>
        <select value={f.status} onChange={set('status')} className={inputCls} aria-label="Status">
          <option value="active">Active</option>
          <option value="left">Left</option>
          <option value="graduated">Graduated</option>
          <option value="all">All statuses</option>
        </select>
      </div>

      {error && <p className="mb-3 text-sm font-semibold text-kpi-red">{error}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide muted">
              {['Student', 'Adm. No', 'Roll', "Father's Name", 'Class', 'Gender', 'Guardian Phone', 'Status'].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={8} className="p-8 text-center muted"><SpinnerGap size={22} className="inline animate-spin" /></td></tr>
            )}
            {!loading && data.items.length === 0 && (
              <tr><td colSpan={8} className="p-10 text-center">
                <p className="font-bold">No students found</p>
                <p className="text-sm muted">{f.q || f.className || f.section || f.gender ? 'Try changing the filters.' : 'Add your first student with New Admission.'}</p>
              </td></tr>
            )}
            {!loading && data.items.map((s) => (
              <tr
                key={s.id}
                onClick={() => nav(`/erp/students/${s.id}`)}
                className="cursor-pointer border-t border-line hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3"><StudentAvatar s={s} /><span className="font-bold">{s.name}</span></div>
                </td>
                <td className="px-4 py-2.5 font-mono text-xs">{s.admissionNo}</td>
                <td className="px-4 py-2.5">{s.rollNo || '—'}</td>
                <td className="px-4 py-2.5">{s.fatherName}</td>
                <td className="px-4 py-2.5">{classLabel(s)}</td>
                <td className="px-4 py-2.5 capitalize">{s.gender}</td>
                <td className="px-4 py-2.5">{s.guardianPhone}</td>
                <td className="px-4 py-2.5"><StatusPill status={s.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.total > 0 && (
        <div className="mt-3 flex items-center justify-between text-sm">
          <p className="muted">{(page - 1) * data.limit + 1}–{Math.min(page * data.limit, data.total)} of {data.total}</p>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className={`${btn.ghost} px-2 disabled:opacity-40`} aria-label="Previous page"><CaretLeft size={16} /></button>
            <span className="self-center font-semibold">{page} / {pages}</span>
            <button disabled={page >= pages} onClick={() => setPage(page + 1)} className={`${btn.ghost} px-2 disabled:opacity-40`} aria-label="Next page"><CaretRight size={16} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
