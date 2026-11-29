import { useCallback, useEffect, useState } from 'react';
import { Plus, SpinnerGap, X, PencilSimple, Trash, CheckCircle, Repeat } from '@phosphor-icons/react';
import { expensesApi, EXPENSE_CATEGORIES, PAY_METHODS } from '../../../lib/api';
import { rs, thisMonth, monthLabel } from '../../../lib/financeApi';
import { PageHead, btn, inputCls } from '../students/common';

const blank = { category: '', description: '', amount: '', dayOfMonth: 1, paidTo: '', method: 'cash', active: true };

function RecurringForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    const body = { ...f, amount: Number(f.amount), dayOfMonth: Number(f.dayOfMonth) };
    const r = f.id ? await expensesApi.updateRecurring(f.id, body) : await expensesApi.addRecurring(body);
    if (!r.ok) return setError(r.data.error);
    onSaved();
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Recurring expense">
      <form onSubmit={save} className="card w-full max-w-lg space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit' : 'Add'} recurring expense</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Description</span>
          <input value={f.description} onChange={set('description')} placeholder="e.g. Building rent" className={inputCls} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Category</span>
            <select value={f.category} onChange={set('category')} className={inputCls}>
              <option value="">Select</option>{Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Amount (Rs.)</span><input type="number" min="1" step="1" value={f.amount} onChange={set('amount')} className={inputCls} /></label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Day of month</span>
            <select value={f.dayOfMonth} onChange={set('dayOfMonth')} className={inputCls}>{Array.from({ length: 28 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Paid by</span>
            <select value={f.method} onChange={set('method')} className={inputCls}>{Object.entries(PAY_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Paid to</span><input value={f.paidTo || ''} onChange={set('paidTo')} className={inputCls} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button disabled={!f.category || !f.description.trim() || !(Number(f.amount) > 0)} className={`${btn.primary} w-full justify-center`}><Repeat size={16} /> Save</button>
      </form>
    </div>
  );
}

export default function Recurring() {
  const [month, setMonth] = useState(thisMonth());
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const r = await expensesApi.recurring(month);
    if (r.ok) setItems(r.data); else setMsg(r.data.error);
  }, [month]);
  useEffect(() => { load(); }, [load]);

  async function record(ids) {
    const r = await expensesApi.record(month, ids);
    if (!r.ok) return setMsg(r.data.error);
    setItems(r.data.items);
    setMsg(r.data.created ? `Recorded ${r.data.created} expense${r.data.created > 1 ? 's' : ''} in the Daily Log for ${monthLabel(month)}.` : 'Nothing new to record.');
  }
  async function remove(x) {
    if (!window.confirm(`Delete the recurring "${x.description}"? Expenses already recorded stay in the Daily Log.`)) return;
    const r = await expensesApi.removeRecurring(x.id);
    if (!r.ok) return setMsg(r.data.error);
    load();
  }
  const active = items?.filter((x) => x.active) || [];
  const pending = active.filter((x) => !x.recordedThisMonth);
  const monthly = active.reduce((a, x) => a + x.amount, 0);

  return (
    <div>
      <PageHead group="Expenses" title="Recurring">
        <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} className={`${inputCls} sm:!w-44`} aria-label="Month" />
        <button onClick={() => setEditing(blank)} className={btn.primary}><Plus size={16} /> Add recurring</button>
      </PageHead>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card p-4"><p className="text-xs font-bold uppercase muted">Monthly total</p><p className="text-2xl font-black">{rs(monthly)}</p><p className="text-xs muted">{active.length} active</p></div>
        <div className="card p-4"><p className="text-xs font-bold uppercase muted">Recorded · {monthLabel(month)}</p><p className="text-2xl font-black text-kpi-green">{active.length - pending.length}</p></div>
        <div className="card flex items-center justify-between gap-2 p-4">
          <div><p className="text-xs font-bold uppercase muted">Not recorded yet</p><p className="text-2xl font-black text-kpi-amber">{pending.length}</p></div>
          {pending.length > 0 && <button onClick={() => record()} className={btn.primary}><CheckCircle size={16} /> Record all</button>}
        </div>
      </div>
      {msg && <p className="mb-3 text-sm font-semibold text-brand">{msg}</p>}

      {!items ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
              <th className="p-3">Expense</th><th className="p-3">Category</th><th className="p-3">Due</th><th className="p-3 text-right">Amount</th><th className="p-3">{monthLabel(month)}</th><th className="p-3" />
            </tr></thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {items.length === 0 && <tr><td colSpan={6} className="p-6 text-center muted">No recurring expenses yet. Add rent, internet, salaries of contract workers and other fixed monthly costs.</td></tr>}
              {items.map((x) => (
                <tr key={x.id} className={x.active ? '' : 'opacity-50'}>
                  <td className="p-3"><p className="font-bold">{x.description}</p><p className="text-xs muted">{[x.paidTo, PAY_METHODS[x.method], !x.active && 'Paused'].filter(Boolean).join(' · ')}</p></td>
                  <td className="p-3"><span className="inline-flex items-center gap-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full" style={{ background: EXPENSE_CATEGORIES[x.category]?.color }} />{EXPENSE_CATEGORIES[x.category]?.label}</span></td>
                  <td className="p-3 text-xs">Day {x.dayOfMonth}</td>
                  <td className="whitespace-nowrap p-3 text-right font-black">{rs(x.amount)}</td>
                  <td className="p-3">
                    {x.recordedThisMonth ? <span className="rounded-full bg-kpi-green/15 px-2 py-0.5 text-xs font-bold text-kpi-green">Recorded</span>
                      : x.active ? <button onClick={() => record([x.id])} className={`${btn.ghost} px-3 py-1 text-xs`}>Record</button>
                      : <span className="text-xs muted">—</span>}
                  </td>
                  <td className="whitespace-nowrap p-3 text-right">
                    <button onClick={() => setEditing({ ...x, paidTo: x.paidTo || '' })} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label="Edit"><PencilSimple size={16} /></button>
                    <button onClick={() => remove(x)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label="Delete"><Trash size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <RecurringForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}
