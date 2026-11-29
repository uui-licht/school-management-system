import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MagnifyingGlass, SpinnerGap, CaretLeft, CaretRight, Wallet, DownloadSimple } from '@phosphor-icons/react';
import { financeApi, rs, monthLabel } from '../../../lib/financeApi';
import { CLASSES, SECTIONS, classLabel } from '../../../data/classes';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

// One list used by Remaining Fees, Paid Fees, Partial Fees and Due Fees.
const PRESETS = {
  outstanding: { title: 'Remaining Fees', hint: 'All challans with a balance still to pay.' },
  paid: { title: 'Paid Fees', hint: 'Challans paid in full.' },
  partial: { title: 'Partial Fees', hint: 'Challans with some payment and a balance left.' },
  due: { title: 'Due Fees', hint: 'Unpaid balances past their due date.' },
};

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

export default function ChallanList({ status }) {
  const p = PRESETS[status];
  const [f, setF] = useState({ month: '', className: '', section: '' });
  const [q, setQ] = useState('');
  const [qd, setQd] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => { const t = setTimeout(() => { setQd(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let live = true;
    setData(null);
    financeApi.challans({ ...f, q: qd, status, page, limit: 50 }).then((r) => live && setData(r.ok ? r.data : { items: [], total: 0, sums: {}, limit: 50 }));
    return () => { live = false; };
  }, [f, qd, page, status]);

  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  async function exportCsv() {
    const r = await financeApi.challans({ ...f, q: qd, status, limit: 2000 });
    if (!r.ok) return;
    const head = ['Challan No', 'Month', 'Student', "Father's Name", 'Admission No', 'Class', 'Phone', 'Net', 'Paid', 'Balance', 'Due Date'];
    const lines = r.data.items.map((c) => [c.challanNo, c.month, c.student.name, c.student.fatherName, c.student.admissionNo, classLabel(c), c.student.guardianPhone,
      c.gross - c.discount, c.paid, c.balance, c.dueDate].map(csvCell).join(','));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', [head.map(csvCell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `${p.title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group="Finance" title={p.title}>
        <button onClick={exportCsv} className={btn.ghost}><DownloadSimple size={16} /> Export CSV</button>
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">{p.hint}</p>

      <div className="mb-4 grid grid-cols-3 gap-3">
        {[['Challans', data?.total], ['Collected', data && rs(data.sums.paid)], [status === 'paid' ? 'Billed (net)' : 'Balance', data && rs(status === 'paid' ? data.sums.net : data.sums.balance)]].map(([k, v]) => (
          <div key={k} className="card p-3"><p className="text-xs muted">{k}</p><p className="text-xl font-black">{v ?? '–'}</p></div>
        ))}
      </div>

      <div className="card mb-4 grid gap-3 p-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <label className="relative">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student, admission no or challan no…" className={`${inputCls} pl-9`} />
        </label>
        <input type="month" value={f.month} onChange={set('month')} className={inputCls} aria-label="Month" />
        <select value={f.className} onChange={set('className')} className={inputCls} aria-label="Class">
          <option value="">All classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={set('section')} className={inputCls} aria-label="Section">
          <option value="">All sections</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide muted">
              {['Challan', 'Month', 'Student', 'Class', 'Net', 'Paid', 'Balance', 'Due Date', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {!data && <tr><td colSpan={9} className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></td></tr>}
            {data?.items.length === 0 && <tr><td colSpan={9} className="p-10 text-center muted">Nothing here.</td></tr>}
            {data?.items.map((c) => (
              <tr key={c.id} className="border-t border-line dark:border-slate-800">
                <td className="px-4 py-2.5 font-mono text-xs">#{c.challanNo}</td>
                <td className="px-4 py-2.5">{monthLabel(c.month)}</td>
                <td className="px-4 py-2.5"><Link to={`/erp/fees_ledger?studentId=${c.studentId}`} className="font-bold hover:text-brand">{c.student.name}</Link><br /><span className="text-xs muted">{c.student.admissionNo} · {c.student.guardianPhone}</span></td>
                <td className="px-4 py-2.5">{classLabel(c)}</td>
                <td className="px-4 py-2.5">{rs(c.gross - c.discount)}</td>
                <td className="px-4 py-2.5">{rs(c.paid)}</td>
                <td className={`px-4 py-2.5 font-bold ${c.balance ? 'text-kpi-red' : 'text-kpi-green'}`}>{rs(c.balance)}</td>
                <td className={`px-4 py-2.5 ${c.overdue ? 'font-bold text-kpi-red' : ''}`}>{fmtDate(c.dueDate)}</td>
                <td className="px-4 py-2.5 text-right">
                  {c.balance > 0 && <Link to={`/erp/fees_collect?studentId=${c.studentId}`} className={`${btn.primary} px-3 py-1.5 text-xs`}><Wallet size={14} /> Collect</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data?.total > data?.limit && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className={`${btn.ghost} px-2 disabled:opacity-40`} aria-label="Previous page"><CaretLeft size={16} /></button>
          <span className="font-semibold">{page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className={`${btn.ghost} px-2 disabled:opacity-40`} aria-label="Next page"><CaretRight size={16} /></button>
        </div>
      )}
    </div>
  );
}
