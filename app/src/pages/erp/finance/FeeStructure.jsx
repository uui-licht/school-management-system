import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash, FloppyDisk, SpinnerGap, Copy, CheckCircle } from '@phosphor-icons/react';
import { financeApi, rs } from '../../../lib/financeApi';
import { CLASSES } from '../../../data/classes';
import { PageHead, btn, inputCls } from '../students/common';

// Common heads in Pakistani schools; the school can type any other.
const SUGGESTED = ['Tuition Fee', 'Admission Fee', 'Exam Fee', 'Transport Fee', 'Computer Lab Fee', 'Sports Fee', 'Annual Charges', 'Stationery'];

export default function FeeStructure() {
  const [all, setAll] = useState(null);           // [{className, head, amount}]
  const [cls, setCls] = useState(CLASSES[3]);     // Class 1
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copyTo, setCopyTo] = useState('');

  useEffect(() => { financeApi.structure().then((r) => setAll(r.ok ? r.data : [])); }, []);
  useEffect(() => {
    if (!all) return;
    const items = all.filter((x) => x.className === cls).map((x) => ({ head: x.head, amount: String(x.amount) }));
    setRows(items.length ? items : [{ head: 'Tuition Fee', amount: '' }]);
    setDirty(false);
    setMsg(null);
  }, [cls, all]);

  const totals = useMemo(() => {
    const m = new Map();
    for (const x of all || []) m.set(x.className, (m.get(x.className) || 0) + x.amount);
    return m;
  }, [all]);

  const upd = (i, k, v) => { setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: k === 'amount' ? v.replace(/\D/g, '').slice(0, 8) : v } : x))); setDirty(true); };
  const total = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);

  async function save(target = cls) {
    setMsg(null);
    const items = rows.filter((r) => r.head.trim() || r.amount).map((r) => ({ head: r.head.trim(), amount: Number(r.amount || 0) }));
    if (items.some((x) => !x.head)) return setMsg({ ok: false, text: 'Every fee head needs a name.' });
    setBusy(true);
    const r = await financeApi.saveStructure(target, items);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setAll((a) => [...a.filter((x) => x.className !== target), ...r.data.items.map((x) => ({ className: target, ...x }))]);
    setMsg({ ok: true, text: target === cls ? `Saved fee structure for ${cls}.` : `Copied to ${target}.` });
    if (target === cls) setDirty(false);
  }

  if (!all) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Finance" title="Fee Structure" />
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <aside className="card p-2">
          {CLASSES.map((c) => (
            <button
              key={c}
              onClick={() => { if (!dirty || confirm('Discard unsaved changes?')) setCls(c); }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${c === cls ? 'bg-brand font-bold text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <span>{c}</span>
              <span className={`text-xs ${c === cls ? 'text-white/80' : 'muted'}`}>{totals.get(c) ? rs(totals.get(c)) : '—'}</span>
            </button>
          ))}
        </aside>

        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black">{cls}</h2>
              <p className="text-sm muted">Monthly fee heads. These amounts are used when challans are generated.</p>
            </div>
            <p className="text-right"><span className="text-xs uppercase muted">Monthly total</span><br /><b className="text-xl">{rs(total)}</b></p>
          </div>

          <datalist id="fee-heads">{SUGGESTED.map((s) => <option key={s} value={s} />)}</datalist>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="flex gap-2">
                <input list="fee-heads" value={r.head} onChange={(e) => upd(i, 'head', e.target.value)} placeholder="Fee head, e.g. Tuition Fee" className={inputCls} aria-label="Fee head" />
                <div className="relative w-40 shrink-0">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs muted">Rs.</span>
                  <input value={r.amount} onChange={(e) => upd(i, 'amount', e.target.value)} inputMode="numeric" placeholder="0" className={`${inputCls} pl-9 text-right`} aria-label="Amount" />
                </div>
                <button onClick={() => { setRows((x) => x.filter((_, j) => j !== i)); setDirty(true); }} className={`${btn.ghost} px-3`} aria-label="Remove fee head"><Trash size={16} /></button>
              </div>
            ))}
          </div>
          <button onClick={() => { setRows((x) => [...x, { head: '', amount: '' }]); setDirty(true); }} className={`${btn.ghost} mt-3`}><Plus size={16} /> Add fee head</button>

          {msg && <p className={`mt-4 flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <select value={copyTo} onChange={(e) => setCopyTo(e.target.value)} className={`${inputCls} sm:!w-44`} aria-label="Copy to class">
                <option value="">Copy to class…</option>
                {CLASSES.filter((c) => c !== cls).map((c) => <option key={c}>{c}</option>)}
              </select>
              <button disabled={!copyTo || busy} onClick={() => save(copyTo)} className={btn.ghost}><Copy size={16} /> Copy</button>
            </div>
            <button disabled={busy || !dirty} onClick={() => save()} className={btn.primary}>
              {busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save {cls}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
