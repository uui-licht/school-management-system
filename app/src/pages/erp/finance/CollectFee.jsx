import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MagnifyingGlass, SpinnerGap, Printer, Wallet, CheckCircle, ArrowCounterClockwise } from '@phosphor-icons/react';
import { studentsApi } from '../../../lib/studentsApi';
import { financeApi, rs, localToday, monthLabel } from '../../../lib/financeApi';
import { classLabel } from '../../../data/classes';
import { PageHead, StudentAvatar, btn, inputCls } from '../students/common';
import Receipt from './Receipt';

const StatusTag = ({ c }) => (
  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${c.overdue ? 'bg-[#FDE2E4] text-kpi-red' : c.status === 'partial' ? 'bg-[#FFF3D6] text-[#B7791F]' : 'bg-slate-100 text-slate-600'}`}>
    {c.overdue ? 'Overdue' : c.status}
  </span>
);

export default function CollectFee() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [student, setStudent] = useState(null);
  const [challans, setChallans] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ amount: '', discount: '', method: 'cash', paidOn: localToday(), note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  // Search students
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => studentsApi.list({ q, status: 'active', limit: 8 }).then((r) => setResults(r.ok ? r.data.items : [])), 250);
    return () => clearTimeout(t);
  }, [q]);

  // Deep link: /erp/fees_collect?studentId=12
  useEffect(() => {
    const id = params.get('studentId');
    if (id && (!student || String(student.id) !== id)) studentsApi.get(id).then((r) => r.ok && pick(r.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  function loadChallans(s) {
    setChallans(null);
    financeApi.challans({ studentId: s.id, status: 'outstanding', limit: 100 }).then((r) => {
      const items = r.ok ? r.data.items.sort((a, b) => a.month.localeCompare(b.month)) : [];
      setChallans(items);
      choose(items[0] || null);
    });
  }
  function pick(s) {
    setStudent(s); setQ(''); setResults([]); setReceipt(null); setError('');
    if (params.get('studentId') !== String(s.id)) setParams({ studentId: String(s.id) }, { replace: true });
    loadChallans(s);
  }
  function choose(c) {
    setSelected(c);
    setForm((f) => ({ ...f, amount: c ? String(c.balance) : '', discount: '', note: '' }));
  }

  const amount = Number(form.amount || 0);
  const discount = Number(form.discount || 0);
  const after = selected ? selected.balance - amount - discount : 0;

  async function collect(e) {
    e.preventDefault();
    setError('');
    if (!selected) return;
    if (amount + discount <= 0) return setError('Enter an amount or a discount.');
    if (after < 0) return setError(`Amount plus discount is more than the balance (${rs(selected.balance)}).`);
    setBusy(true);
    const r = await financeApi.pay({ challanId: selected.id, amount, discount, method: form.method, paidOn: form.paidOn, note: form.note });
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    if (r.data.payment) setReceipt({ payment: r.data.payment, challan: r.data.challan });
    loadChallans(student);
  }

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: ['amount', 'discount'].includes(k) ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value }));
  const totalDue = (challans || []).reduce((a, c) => a + c.balance, 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Finance" title="Collect Fee" />

      {/* Student search */}
      <div className="relative mb-4">
        <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student by name, father's name, admission no or phone…" className={`${inputCls} py-3 pl-10`} />
        {results.length > 0 && (
          <ul className="card absolute z-20 mt-1 w-full overflow-hidden p-1">
            {results.map((s) => (
              <li key={s.id}>
                <button onClick={() => pick(s)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  <StudentAvatar s={s} size={32} />
                  <span className="flex-1"><b>{s.name}</b> <span className="text-sm muted">{s.gender === 'female' ? 'D/o' : 'S/o'} {s.fatherName}</span></span>
                  <span className="text-xs muted">{classLabel(s)} · {s.admissionNo}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!student ? (
        <div className="card flex flex-col items-center gap-2 p-12 text-center">
          <Wallet size={40} className="text-brand" />
          <p className="font-bold">Search for a student to collect fee</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <section className="card">
            <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 dark:border-slate-800">
              <StudentAvatar s={student} size={44} />
              <div className="flex-1">
                <p className="font-black">{student.name}</p>
                <p className="text-sm muted">{classLabel(student)} · {student.admissionNo} · {student.fatherName}</p>
              </div>
              <div className="text-right"><p className="text-xs uppercase muted">Total outstanding</p><p className="text-xl font-black text-kpi-red">{rs(totalDue)}</p></div>
            </div>
            {challans === null ? (
              <p className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></p>
            ) : challans.length === 0 ? (
              <p className="p-8 text-center text-sm muted">No outstanding challans. <Link to={`/erp/fees_ledger?studentId=${student.id}`} className="font-bold text-brand">View ledger</Link></p>
            ) : (
              <ul className="divide-y divide-line dark:divide-slate-800">
                {challans.map((c) => (
                  <li key={c.id}>
                    <label className={`flex cursor-pointer items-center gap-3 px-4 py-3 ${selected?.id === c.id ? 'bg-brand/5' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                      <input type="radio" name="challan" checked={selected?.id === c.id} onChange={() => choose(c)} />
                      <div className="flex-1">
                        <p className="font-bold">{monthLabel(c.month)} <StatusTag c={c} /></p>
                        <p className="text-xs muted">Challan #{c.challanNo} · {c.items.map((i) => i.head).join(', ')}</p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="font-black">{rs(c.balance)}</p>
                        {c.paid + c.discount > 0 && <p className="text-xs muted">of {rs(c.gross)}</p>}
                      </div>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside>
            {selected && (
              <form onSubmit={collect} className="card space-y-3 p-5">
                <h3 className="font-black">Payment for {monthLabel(selected.month)}</h3>
                <dl className="space-y-1 rounded-lg bg-page p-3 text-sm dark:bg-slate-800">
                  {selected.items.map((i) => <div key={i.head} className="flex justify-between"><dt className="muted">{i.head}</dt><dd>{rs(i.amount)}</dd></div>)}
                  {selected.discount > 0 && <div className="flex justify-between"><dt className="muted">Discount given</dt><dd>-{rs(selected.discount)}</dd></div>}
                  {selected.paid > 0 && <div className="flex justify-between"><dt className="muted">Already paid</dt><dd>-{rs(selected.paid)}</dd></div>}
                  <div className="flex justify-between border-t border-line pt-1 font-black dark:border-slate-700"><dt>Balance</dt><dd>{rs(selected.balance)}</dd></div>
                </dl>
                <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Amount received</span>
                  <input value={form.amount} onChange={setF('amount')} inputMode="numeric" className={`${inputCls} text-lg font-bold`} /></label>
                <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Discount / concession</span>
                  <input value={form.discount} onChange={setF('discount')} inputMode="numeric" placeholder="0" className={inputCls} /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Method</span>
                    <select value={form.method} onChange={setF('method')} className={inputCls}>
                      <option value="cash">Cash</option><option value="bank">Bank</option><option value="online">Online</option>
                    </select></label>
                  <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Date</span>
                    <input type="date" max={localToday()} value={form.paidOn} onChange={setF('paidOn')} className={inputCls} /></label>
                </div>
                <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Note</span>
                  <input value={form.note} onChange={setF('note')} placeholder="Optional" className={inputCls} /></label>
                <p className={`text-sm ${after < 0 ? 'font-bold text-kpi-red' : 'muted'}`}>Balance after this: <b>{rs(Math.max(after, 0))}</b>{after < 0 && ' (too much)'}</p>
                {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
                <button disabled={busy} className={`${btn.primary} w-full justify-center py-3`}>
                  {busy ? <SpinnerGap size={16} className="animate-spin" /> : <CheckCircle size={16} weight="bold" />} Collect {rs(amount)}
                </button>
              </form>
            )}
          </aside>
        </div>
      )}

      {receipt && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Receipt">
          <div className="w-full max-w-md">
            <div className="print-area"><Receipt payment={receipt.payment} challan={receipt.challan} /></div>
            <div className="mt-3 flex justify-center gap-2">
              <button onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print receipt</button>
              <button onClick={() => setReceipt(null)} className={btn.ghost}><ArrowCounterClockwise size={16} /> Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
