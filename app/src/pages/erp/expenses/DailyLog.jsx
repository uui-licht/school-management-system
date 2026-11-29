import { useCallback, useEffect, useState } from 'react';
import { Plus, SpinnerGap, X, PencilSimple, Trash, Receipt, MagnifyingGlass } from '@phosphor-icons/react';
import { expensesApi, EXPENSE_CATEGORIES, PAY_METHODS } from '../../../lib/api';
import { rs, localToday } from '../../../lib/financeApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const blank = () => ({ date: localToday(), category: '', description: '', amount: '', method: 'cash', paidTo: '', reference: '' });

export function ExpenseForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const body = { ...f, amount: Number(f.amount) };
    const r = f.id ? await expensesApi.update(f.id, body) : await expensesApi.create(body);
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onSaved();
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Expense">
      <form onSubmit={save} className="card w-full max-w-lg space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit expense' : 'Add expense'}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Date</span><input type="date" max={localToday()} value={f.date} onChange={set('date')} className={inputCls} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Category</span>
            <select value={f.category} onChange={set('category')} className={inputCls}>
              <option value="">Select</option>{Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select></label>
        </div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Description</span>
          <input value={f.description} onChange={set('description')} placeholder="e.g. Electricity bill — October" className={inputCls} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Amount (Rs.)</span><input type="number" min="1" step="1" value={f.amount} onChange={set('amount')} className={inputCls} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Paid by</span>
            <select value={f.method} onChange={set('method')} className={inputCls}>{Object.entries(PAY_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Paid to (optional)</span><input value={f.paidTo || ''} onChange={set('paidTo')} placeholder="Vendor / person" className={inputCls} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Bill / receipt no (optional)</span><input value={f.reference || ''} onChange={set('reference')} className={inputCls} /></label>
        </div>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button disabled={busy || !f.category || !f.description.trim() || !(Number(f.amount) > 0)} className={`${btn.primary} w-full justify-center`}><Receipt size={16} /> {f.id ? 'Save' : 'Add expense'}</button>
      </form>
    </div>
  );
}

const monthStart = () => `${localToday().slice(0, 7)}-01`;

export default function DailyLog() {
  const [filters, setFilters] = useState({ from: monthStart(), to: localToday(), category: '', q: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const load = useCallback(async () => {
    const r = await expensesApi.list(filters);
    if (r.ok) { setData(r.data); setError(''); } else setError(r.data.error);
  }, [filters]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  async function remove(e) {
    if (!window.confirm(`Delete "${e.description}" (${rs(e.amount)})?`)) return;
    const r = await expensesApi.remove(e.id);
    if (!r.ok) return setError(r.data.error);
    load();
  }
  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  const cats = data ? Object.entries(data.byCategory).sort((a, b) => b[1] - a[1]) : [];

  return (
    <div>
      <PageHead group="Expenses" title="Daily Log">
        <button onClick={() => setEditing(blank())} className={btn.primary}><Plus size={16} /> Add expense</button>
      </PageHead>

      <div className="card mb-4 flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">From</span><input type="date" value={filters.from} max={filters.to} onChange={setF('from')} className={`${inputCls} sm:!w-44`} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">To</span><input type="date" value={filters.to} min={filters.from} max={localToday()} onChange={setF('to')} className={`${inputCls} sm:!w-44`} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Category</span>
          <select value={filters.category} onChange={setF('category')} className={`${inputCls} sm:!w-52`}>
            <option value="">All categories</option>{Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select></label>
        <label className="relative block flex-1"><span className="mb-1 block text-xs font-bold uppercase">Search</span>
          <MagnifyingGlass size={16} className="absolute bottom-2.5 left-3 muted" />
          <input value={filters.q} onChange={setF('q')} placeholder="Description, vendor, bill no" className={`${inputCls} pl-9`} /></label>
      </div>

      {error && <p className="mb-3 text-sm font-semibold text-kpi-red">{error}</p>}
      {!data ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
                <th className="p-3">Date</th><th className="p-3">Expense</th><th className="p-3">Category</th><th className="p-3">Paid</th><th className="p-3 text-right">Amount</th><th className="p-3" />
              </tr></thead>
              <tbody className="divide-y divide-line dark:divide-slate-800">
                {data.items.length === 0 && <tr><td colSpan={6} className="p-6 text-center muted">No expenses in this period.</td></tr>}
                {data.items.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap p-3">{fmtDate(e.date)}</td>
                    <td className="p-3"><p className="font-bold">{e.description}</p>
                      <p className="text-xs muted">{[e.paidTo, e.reference && `#${e.reference}`, e.recurringId && 'Recurring', e.by && `by ${e.by}`].filter(Boolean).join(' · ')}</p></td>
                    <td className="p-3"><span className="inline-flex items-center gap-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full" style={{ background: EXPENSE_CATEGORIES[e.category]?.color }} />{EXPENSE_CATEGORIES[e.category]?.label || e.category}</span></td>
                    <td className="p-3 text-xs">{PAY_METHODS[e.method]}</td>
                    <td className="whitespace-nowrap p-3 text-right font-black">{rs(e.amount)}</td>
                    <td className="whitespace-nowrap p-3 text-right">
                      {e.canEdit && <>
                        <button onClick={() => setEditing({ ...e, paidTo: e.paidTo || '', reference: e.reference || '' })} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label="Edit"><PencilSimple size={16} /></button>
                        <button onClick={() => remove(e)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label="Delete"><Trash size={16} /></button>
                      </>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card h-fit p-4">
            <p className="text-xs font-bold uppercase muted">Total for period</p>
            <p className="mb-3 text-2xl font-black">{rs(data.total)}</p>
            <p className="text-xs muted">{fmtDate(data.from)} – {fmtDate(data.to)} · {data.items.length} entries</p>
            {cats.length > 0 && <ul className="mt-4 space-y-2">
              {cats.map(([k, v]) => (
                <li key={k}>
                  <div className="flex justify-between text-xs font-bold"><span>{EXPENSE_CATEGORIES[k]?.label || k}</span><span>{rs(v)}</span></div>
                  <div className="mt-1 h-1.5 rounded bg-page dark:bg-slate-800"><div className="h-1.5 rounded" style={{ width: `${Math.max(3, (v / data.total) * 100)}%`, background: EXPENSE_CATEGORIES[k]?.color }} /></div>
                </li>
              ))}
            </ul>}
          </div>
        </div>
      )}
      {editing && <ExpenseForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}
