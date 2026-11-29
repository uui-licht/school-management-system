import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MagnifyingGlass, SpinnerGap, Printer, Wallet, Notebook } from '@phosphor-icons/react';
import { studentsApi } from '../../../lib/studentsApi';
import { financeApi, rs } from '../../../lib/financeApi';
import { classLabel } from '../../../data/classes';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, StudentAvatar, btn, inputCls, fmtDate } from '../students/common';

export default function Ledger() {
  const me = useCurrentSchool();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const studentId = params.get('studentId');

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => studentsApi.list({ q, status: 'all', limit: 8 }).then((r) => setResults(r.ok ? r.data.items : [])), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!studentId) { setData(null); return; }
    setLoading(true);
    financeApi.ledger(studentId).then((r) => { setLoading(false); setData(r.ok ? r.data : null); });
  }, [studentId]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead group="Finance" title="Ledger">
        {data && <button onClick={() => window.print()} className={btn.ghost}><Printer size={16} /> Print</button>}
        {data && data.totals.balance > 0 && <Link to={`/erp/fees_collect?studentId=${studentId}`} className={btn.primary}><Wallet size={16} /> Collect Fee</Link>}
      </PageHead>

      <div className="relative mb-4">
        <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student…" className={`${inputCls} py-3 pl-10`} />
        {results.length > 0 && (
          <ul className="card absolute z-20 mt-1 w-full p-1">
            {results.map((s) => (
              <li key={s.id}>
                <button onClick={() => { setParams({ studentId: String(s.id) }); setQ(''); setResults([]); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  <StudentAvatar s={s} size={32} /><b className="flex-1">{s.name}</b><span className="text-xs muted">{classLabel(s)} · {s.admissionNo}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {loading && <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>}
      {!loading && !data && (
        <div className="card flex flex-col items-center gap-2 p-12 text-center"><Notebook size={40} className="text-brand" /><p className="font-bold">Search for a student to see their fee ledger</p></div>
      )}
      {!loading && data && (
        <div className="print-area card p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest muted">{me.schoolName} · Fee Ledger</p>
              <h2 className="text-xl font-black">{data.student.name}</h2>
              <p className="text-sm muted">{data.student.fatherName} · {classLabel(data.student)} · {data.student.admissionNo}</p>
            </div>
            <div className="grid grid-cols-4 gap-4 text-right text-sm">
              {[['Billed', data.totals.billed], ['Discount', data.totals.discount], ['Paid', data.totals.paid], ['Balance', data.totals.balance]].map(([k, v]) => (
                <div key={k}><p className="text-xs uppercase muted">{k}</p><p className={`font-black ${k === 'Balance' && v > 0 ? 'text-kpi-red' : ''}`}>{rs(v)}</p></div>
              ))}
            </div>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-wide muted dark:border-slate-800">
                <th className="py-2">Date</th><th>Reference</th><th>Description</th><th className="text-right">Charge</th><th className="text-right">Credit</th><th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.length === 0 && <tr><td colSpan={6} className="py-8 text-center muted">No fee records yet.</td></tr>}
              {data.entries.map((e, i) => (
                <tr key={i} className="border-b border-line last:border-0 dark:border-slate-800">
                  <td className="py-2">{fmtDate(e.date)}</td>
                  <td className="font-mono text-xs">{e.ref}</td>
                  <td>{e.description}</td>
                  <td className="text-right">{e.debit ? rs(e.debit) : ''}</td>
                  <td className="text-right text-kpi-green">{e.credit ? rs(e.credit) : ''}</td>
                  <td className="text-right font-bold">{rs(e.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
