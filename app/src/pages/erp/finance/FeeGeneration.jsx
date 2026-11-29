import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lightning, SpinnerGap, CheckCircle, Warning } from '@phosphor-icons/react';
import { financeApi, rs, thisMonth, monthLabel, defaultDue } from '../../../lib/financeApi';
import { CLASSES } from '../../../data/classes';
import { PageHead, btn, inputCls } from '../students/common';

export default function FeeGeneration() {
  const [month, setMonth] = useState(thisMonth());
  const [dueDate, setDueDate] = useState(defaultDue(thisMonth()));
  const [all, setAll] = useState(true);
  const [classes, setClasses] = useState([]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');

  const body = { month, dueDate, classes: all ? [] : classes };

  useEffect(() => {
    setDone(null);
    if (!month || (!all && !classes.length)) { setPreview(null); return; }
    let live = true;
    financeApi.previewGenerate(body).then((r) => { if (live) { setPreview(r.ok ? r.data : null); setError(r.ok ? '' : r.data.error); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, all, classes.join(',')]);

  async function generate() {
    setBusy(true); setError('');
    const r = await financeApi.generate(body);
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    setDone(r.data);
    setPreview({ count: 0, total: 0, skippedExisting: r.data.skippedExisting + r.data.created, noStructure: r.data.noStructure });
  }

  const toggle = (c) => setClasses((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHead group="Finance" title="Fee Generation" />
      <section className="card space-y-5 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide">Billing month</span>
            <input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setDueDate(defaultDue(e.target.value)); }} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide">Due date</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputCls} />
          </label>
        </div>

        <div>
          <span className="mb-2 block text-xs font-bold uppercase tracking-wide">Classes</span>
          <label className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> All classes
          </label>
          {!all && (
            <div className="flex flex-wrap gap-2">
              {CLASSES.map((c) => (
                <button key={c} type="button" onClick={() => toggle(c)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${classes.includes(c) ? 'bg-brand text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        {preview && (
          <div className="rounded-xl bg-page p-4 dark:bg-slate-800">
            <p className="text-sm">
              <b>{preview.count}</b> new challan{preview.count === 1 ? '' : 's'} for <b>{monthLabel(month)}</b>, total <b>{rs(preview.total)}</b>.
            </p>
            {preview.skippedExisting > 0 && <p className="mt-1 text-sm muted">{preview.skippedExisting} student(s) already have a challan for this month and will be skipped.</p>}
            {preview.noStructure.length > 0 && (
              <p className="mt-2 flex items-start gap-2 text-sm text-[#B7791F]">
                <Warning size={18} className="shrink-0" />
                <span>No fee structure for {preview.noStructure.join(', ')}; those students are skipped. <Link to="/erp/fees_structure" className="font-bold text-brand">Set fee structure</Link></span>
              </p>
            )}
          </div>
        )}

        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        {done && (
          <p className="flex items-center gap-2 text-sm font-semibold text-kpi-green">
            <CheckCircle size={18} weight="fill" /> Generated {done.created} challan(s), total {rs(done.total)}.
            <Link to="/erp/fees_bulk_print" className="text-brand">Print challans</Link>
          </p>
        )}

        <div className="flex justify-end">
          <button onClick={generate} disabled={busy || !preview?.count || !dueDate} className={btn.primary}>
            {busy ? <SpinnerGap size={16} className="animate-spin" /> : <Lightning size={16} weight="fill" />} Generate Challans
          </button>
        </div>
      </section>
    </div>
  );
}
