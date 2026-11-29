import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, SpinnerGap, X, Exam, Medal, Trash, FloppyDisk } from '@phosphor-icons/react';
import { examsApi } from '../../../lib/examsApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

function GradingScale({ onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => { examsApi.grading().then((r) => r.ok && setRows(r.data.scale.map((g) => ({ ...g, minPct: String(g.minPct), remark: g.remark || '' })))); }, []);
  const upd = (i, k, v) => { setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x))); setSaved(false); };
  async function save() {
    setError('');
    const r = await examsApi.saveGrading(rows.map((g) => ({ ...g, minPct: Number(g.minPct) })));
    if (!r.ok) return setError(r.data.error);
    setRows(r.data.scale.map((g) => ({ ...g, minPct: String(g.minPct), remark: g.remark || '' })));
    setSaved(true);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Grading scale">
      <div className="card w-full max-w-md space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">Grading scale</h3><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <p className="text-xs muted">A student gets the first grade whose minimum % they reach. The lowest band must start at 0%.</p>
        {!rows ? <SpinnerGap size={20} className="animate-spin text-brand" /> : (
          <div className="space-y-2">
            <div className="grid grid-cols-[80px_70px_1fr_36px] gap-2 text-[11px] font-bold uppercase muted"><span>From %</span><span>Grade</span><span>Remark</span><span /></div>
            {rows.map((g, i) => (
              <div key={i} className="grid grid-cols-[80px_70px_1fr_36px] gap-2">
                <input value={g.minPct} onChange={(e) => upd(i, 'minPct', e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className={inputCls} aria-label="Minimum percent" />
                <input value={g.grade} onChange={(e) => upd(i, 'grade', e.target.value)} className={inputCls} aria-label="Grade" />
                <input value={g.remark} onChange={(e) => upd(i, 'remark', e.target.value)} className={inputCls} aria-label="Remark" />
                <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className={`${btn.ghost} px-2`} aria-label="Remove"><Trash size={14} /></button>
              </div>
            ))}
            <button onClick={() => setRows([...rows, { minPct: '', grade: '', remark: '' }])} className={btn.ghost}><Plus size={16} /> Add band</button>
          </div>
        )}
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        {saved && <p className="text-sm font-semibold text-kpi-green">Saved. Results use the new scale.</p>}
        <button onClick={save} className={`${btn.primary} w-full justify-center`}><FloppyDisk size={16} /> Save scale</button>
      </div>
    </div>
  );
}

export default function ExamsList() {
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [grading, setGrading] = useState(false);

  useEffect(() => { examsApi.list().then((r) => setRows(r.ok ? r.data : [])); }, []);

  async function create(e) {
    e.preventDefault();
    const r = await examsApi.create(form);
    if (!r.ok) return setForm({ ...form, error: r.data.error });
    nav(`/erp/exams/${r.data.id}`);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead group="Academics" title="Exams & Results">
        <button onClick={() => setGrading(true)} className={btn.ghost}><Medal size={16} /> Grading scale</button>
        <button onClick={() => setForm({ name: '', startDate: '', endDate: '' })} className={btn.primary}><Plus size={16} weight="bold" /> New Exam</button>
      </PageHead>

      {!rows ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-12 text-center">
          <Exam size={40} className="text-brand" />
          <p className="font-bold">No exams yet</p>
          <p className="max-w-md text-sm muted">Create an exam (e.g. Mid Term 2026), set each class's papers, enter marks, and the results, grades and positions are worked out for you.</p>
          <button onClick={() => setForm({ name: '', startDate: '', endDate: '' })} className={`${btn.primary} mt-2`}><Plus size={16} /> New Exam</button>
        </div>
      ) : (
        <div className="card divide-y divide-line dark:divide-slate-800">
          {rows.map((e) => (
            <Link key={e.id} to={`/erp/exams/${e.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><Exam size={20} weight="fill" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{e.name}</p>
                <p className="text-xs muted">{e.startDate ? `${fmtDate(e.startDate)}${e.endDate ? ` – ${fmtDate(e.endDate)}` : ''}` : 'No dates'} · {e.classes} class(es) · {e.papers} paper(s) · {e.marksEntered} marks entered</p>
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${e.published ? 'bg-[#DFF5E6] text-kpi-green' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                {e.published ? 'Published' : 'Draft'}
              </span>
            </Link>
          ))}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-label="New exam">
          <form onSubmit={create} className="card w-full max-w-sm space-y-3 p-5">
            <div className="flex items-center justify-between"><h3 className="font-black">New Exam</h3><button type="button" onClick={() => setForm(null)} aria-label="Close"><X size={18} /></button></div>
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Name</span>
              <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Mid Term 2026" className={inputCls} /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Starts</span><input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={inputCls} /></label>
              <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Ends</span><input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={inputCls} /></label>
            </div>
            {form.error && <p className="text-sm font-semibold text-kpi-red">{form.error}</p>}
            <button className={`${btn.primary} w-full justify-center`}><Plus size={16} /> Create exam</button>
          </form>
        </div>
      )}
      {grading && <GradingScale onClose={() => setGrading(false)} />}
    </div>
  );
}
