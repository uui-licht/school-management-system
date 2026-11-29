import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, SpinnerGap, X, PencilSimple, Trash, LinkSimple, Notebook, CheckSquare } from '@phosphor-icons/react';
import { homeworkApi, TASK_TYPES, getSession } from '../../../lib/api';
import { localToday } from '../../../lib/financeApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

function TaskForm({ initial, pairs, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const classes = useMemo(() => [...new Map(pairs.map((p) => [p.classId, p.classLabel])).entries()], [pairs]);
  const subjects = pairs.filter((p) => p.classId === Number(f.classId));
  async function save(e) {
    e.preventDefault();
    const body = { ...f, classId: Number(f.classId), subjectId: Number(f.subjectId), dueOn: f.type === 'classwork' ? null : f.dueOn || null };
    const r = f.id ? await homeworkApi.update(f.id, body) : await homeworkApi.create(body);
    if (!r.ok) return setError(r.data.error);
    onSaved();
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Homework">
      <form onSubmit={save} className="card w-full max-w-lg space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit' : 'Post'} {TASK_TYPES[f.type].label.toLowerCase()}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="flex rounded-lg bg-page p-1 dark:bg-slate-800">
          {Object.entries(TASK_TYPES).map(([k, v]) => (
            <button type="button" key={k} onClick={() => setF({ ...f, type: k })} className={`flex-1 rounded-md py-1.5 text-sm font-bold ${f.type === k ? 'bg-white text-brand shadow-card dark:bg-slate-900' : 'muted'}`}>{v.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Class</span>
            <select value={f.classId} onChange={(e) => setF({ ...f, classId: e.target.value, subjectId: '' })} className={inputCls}>
              <option value="">Select</option>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
            </select></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Subject</span>
            <select value={f.subjectId} onChange={(e) => setF({ ...f, subjectId: e.target.value })} className={inputCls} disabled={!f.classId}>
              <option value="">Select</option>{subjects.map((s) => <option key={s.subjectId} value={s.subjectId}>{s.subject}</option>)}
            </select></label>
        </div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Title</span>
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Exercise 3.2, Q1–10" className={inputCls} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Details</span>
          <textarea rows={3} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} className={`${inputCls} resize-y`} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Link (optional)</span>
          <input value={f.linkUrl} onChange={(e) => setF({ ...f, linkUrl: e.target.value })} placeholder="https://… (video, worksheet)" className={inputCls} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Date</span><input type="date" value={f.assignedOn} onChange={(e) => setF({ ...f, assignedOn: e.target.value })} className={inputCls} /></label>
          {f.type !== 'classwork' && <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Due</span><input type="date" min={f.assignedOn} value={f.dueOn} onChange={(e) => setF({ ...f, dueOn: e.target.value })} className={inputCls} /></label>}
        </div>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button disabled={!f.classId || !f.subjectId || !f.title.trim()} className={`${btn.primary} w-full justify-center`}><Notebook size={16} /> {f.id ? 'Save' : 'Post to class'}</button>
      </form>
    </div>
  );
}

const CHECK = { done: ['Done', 'bg-kpi-green text-white'], incomplete: ['Incomplete', 'bg-kpi-amber text-white'], not_done: ['Not done', 'bg-kpi-red text-white'] };

/** Check a task: who did it (students can also self-mark "done" in the app). */
export function TaskCheck({ taskId, onClose }) {
  const [t, setT] = useState(null);
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState('');
  useEffect(() => { homeworkApi.get(taskId).then((r) => { if (r.ok) { setT(r.data); setRows(r.data.students); } }); }, [taskId]);
  const upd = (i, patch) => setRows((x) => x.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  async function save() {
    const r = await homeworkApi.check(taskId, rows.map((x) => ({ studentId: x.id, checked: x.checked, remark: x.remark })));
    setMsg(r.ok ? 'Saved. Students and parents can see this in the app.' : r.data.error);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Check work">
      <div className="card w-full max-w-2xl p-5">
        {!t ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
          <>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div><h3 className="font-black">{t.title}</h3><p className="text-xs muted">{t.classLabel} · {t.subject}{t.dueOn ? ` · due ${fmtDate(t.dueOn)}` : ''}</p></div>
              <button onClick={onClose} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="mb-2 flex gap-2"><button onClick={() => setRows(rows.map((r) => ({ ...r, checked: 'done' })))} className={`${btn.ghost} px-3 py-1 text-xs`}>All done</button></div>
            <ul className="max-h-[55vh] divide-y divide-line overflow-y-auto dark:divide-slate-800">
              {rows.map((s, i) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="min-w-[160px] flex-1"><p className="font-semibold">{s.name}</p><p className="text-xs muted">{s.rollNo ? `Roll ${s.rollNo} · ` : ''}{s.studentDone ? '✓ marked done in app' : 'not marked in app'}</p></div>
                  <div className="flex gap-1">
                    {Object.entries(CHECK).map(([k, [l, on]]) => (
                      <button key={k} onClick={() => upd(i, { checked: s.checked === k ? null : k })} className={`rounded-md px-2 py-1 text-[11px] font-bold ${s.checked === k ? on : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{l}</button>
                    ))}
                  </div>
                  <input value={s.remark} onChange={(e) => upd(i, { remark: e.target.value })} placeholder="Remark" className={`${inputCls} !w-40 py-1 text-xs`} aria-label={`Remark for ${s.name}`} />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-kpi-green">{msg}</span>
              <button onClick={save} className={btn.primary}><CheckSquare size={16} /> Save checking</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function Homework() {
  const isPrincipal = getSession()?.role === 'principal';
  const [opt, setOpt] = useState(null);
  const [f, setF] = useState({ type: '', classId: '' });
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [check, setCheck] = useState(null);

  const load = useCallback(() => { setRows(null); homeworkApi.list(f).then((r) => setRows(r.ok ? r.data : [])); }, [f]);
  useEffect(() => { homeworkApi.options().then((r) => setOpt(r.ok ? r.data : { pairs: [] })); }, []);
  useEffect(() => { load(); }, [load]);

  const blank = (type = 'homework') => ({ type, classId: f.classId || '', subjectId: '', title: '', details: '', linkUrl: '', assignedOn: localToday(), dueOn: '' });
  const classes = [...new Map((opt?.pairs || []).map((p) => [p.classId, p.classLabel])).entries()];
  const canEdit = (t) => t.canEdit;

  async function del(t) {
    if (!confirm(`Delete "${t.title}"?`)) return;
    await homeworkApi.remove(t.id); load();
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Academics" title="Homework & Classwork">
        <button onClick={() => setForm(blank())} disabled={!opt?.pairs.length} className={btn.primary}><Plus size={16} weight="bold" /> Post</button>
      </PageHead>
      {opt && !opt.pairs.length && (
        <p className="mb-4 rounded-xl bg-[#FFF3D6] p-3 text-sm text-slate-800">
          {isPrincipal ? <>No class subjects yet. Set subjects and teachers on each <Link to="/erp/classes_all" className="font-bold text-brand">class page</Link> first.</>
            : "You're not assigned to any class subject yet. Ask the principal to set you as a subject teacher or class teacher."}
        </p>
      )}
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-lg bg-page p-1 dark:bg-slate-800">
          {[['', 'All'], ...Object.entries(TASK_TYPES).map(([k, v]) => [k, v.label])].map(([k, l]) => (
            <button key={l} onClick={() => setF({ ...f, type: k })} className={`rounded-md px-3 py-1.5 text-sm font-bold ${f.type === k ? 'bg-white text-brand shadow-card dark:bg-slate-900' : 'muted'}`}>{l}</button>
          ))}
        </div>
        <select value={f.classId} onChange={(e) => setF({ ...f, classId: e.target.value })} className={`${inputCls} sm:!w-48`} aria-label="Class">
          <option value="">All my classes</option>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
        </select>
      </div>

      {!rows ? <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
        : rows.length === 0 ? (
          <div className="card flex flex-col items-center gap-2 p-12 text-center"><Notebook size={40} className="text-brand" /><p className="font-bold">Nothing posted yet</p>
            <p className="text-sm muted">Posted homework, classwork and assignments appear in the student & parent app straight away.</p></div>
        ) : (
          <div className="space-y-3">
            {rows.map((t) => (
              <article key={t.id} className="card p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${TASK_TYPES[t.type].tone}`}>{TASK_TYPES[t.type].label}</span>
                      <b>{t.title}</b>
                    </p>
                    <p className="text-xs muted">{t.classLabel} · {t.subject} · {fmtDate(t.assignedOn)}{t.dueOn ? ` · due ${fmtDate(t.dueOn)}` : ''}{t.by ? ` · by ${t.by}` : ''}</p>
                    {t.details && <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{t.details}</p>}
                    {t.linkUrl && <a href={t.linkUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand"><LinkSimple size={14} /> Open link</a>}
                  </div>
                  <div className="text-right text-xs">
                    <p><b>{t.checkedDone}</b>/{t.students} checked done</p>
                    <p className="muted">{t.studentDone} marked done in app</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap justify-end gap-1">
                  <button onClick={() => setCheck(t.id)} className={`${btn.ghost} px-3 py-1.5 text-xs`}><CheckSquare size={14} /> Check</button>
                  {canEdit(t) && <button onClick={() => setForm({ ...t, classId: String(t.classId), subjectId: String(t.subjectId), details: t.details || '', linkUrl: t.linkUrl || '', dueOn: t.dueOn || '' })} className={`${btn.ghost} px-2`} aria-label="Edit"><PencilSimple size={16} /></button>}
                  {canEdit(t) && <button onClick={() => del(t)} className={`${btn.ghost} px-2`} aria-label="Delete"><Trash size={16} /></button>}
                </div>
              </article>
            ))}
          </div>
        )}
      {form && <TaskForm initial={form} pairs={opt.pairs} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {check && <TaskCheck taskId={check} onClose={() => { setCheck(null); load(); }} />}
    </div>
  );
}
