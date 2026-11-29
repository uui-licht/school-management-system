import { useCallback, useEffect, useState } from 'react';
import { Plus, SpinnerGap, X, Trash, PencilSimple, ChartBar, ArrowUp, ArrowDown, CheckCircle, Circle, Lightning } from '@phosphor-icons/react';
import { call } from '../../../lib/api';
import { PageHead, btn, inputCls } from '../students/common';

const api = {
  options: () => call('GET', '/api/quizzes/options'),
  list: () => call('GET', '/api/quizzes'),
  get: (id) => call('GET', `/api/quizzes/${id}`),
  add: (d) => call('POST', '/api/quizzes', d),
  update: (id, d) => call('PUT', `/api/quizzes/${id}`, d),
  remove: (id) => call('DELETE', `/api/quizzes/${id}`),
  results: (id) => call('GET', `/api/quizzes/${id}/results`),
};
export const QUIZ_STATE = { draft: ['Draft', 'bg-slate-100 text-slate-500'], upcoming: ['Upcoming', 'bg-[#FFF3D6] text-[#B7791F]'],
  open: ['Open now', 'bg-[#DFF5E6] text-kpi-green'], closed: ['Closed', 'bg-brand/10 text-brand'] };
const SHOW = { after_submit: 'Right after submitting', after_close: 'After the quiz closes', never: 'Never (score only)' };
const pad = (n) => String(n).padStart(2, '0');
const dtLocal = (mins) => { const d = new Date(Date.now() + mins * 60_000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const fmtDT = (s) => (s ? new Date(s.replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const newQ = (type = 'mcq') => ({ type, text: '', options: type === 'truefalse' ? ['True', 'False'] : ['', '', '', ''], correct: 0, marks: 1 });

function Editor({ options, initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = !!initial.attempts;
  const classes = [...new Map(options.map((o) => [o.classId, o.classLabel])).entries()];
  const subjects = options.filter((o) => o.classId === Number(f.classId));
  const setQ = (i, patch) => setF({ ...f, questions: f.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) });
  const moveQ = (i, d) => { const a = [...f.questions]; [a[i], a[i + d]] = [a[i + d], a[i]]; setF({ ...f, questions: a }); };
  async function save(status) {
    setBusy(true); setError('');
    const body = { ...f, status, timeLimit: f.timeLimit ? Number(f.timeLimit) : null,
      questions: f.questions.map((q) => ({ ...q, options: q.type === 'truefalse' ? ['True', 'False'] : q.options.filter((o) => o.trim()), marks: Number(q.marks) })) };
    const r = f.id ? await api.update(f.id, body) : await api.add(body);
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onSaved(r.data);
  }
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Quiz editor">
      <div className="card mx-auto w-full max-w-3xl space-y-4 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit quiz' : 'New quiz'}</h3><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        {locked && <p className="rounded-lg bg-[#FFF3D6] p-2 text-sm font-semibold text-[#B7791F]">Students have started this quiz, so the questions and time limit are locked. You can still change the title, times and when answers are shown.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <select value={f.classId} disabled={!!f.id} onChange={(e) => setF({ ...f, classId: e.target.value, subjectId: '' })} className={inputCls} aria-label="Class">
            <option value="">Class</option>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
          <select value={f.subjectId} disabled={!!f.id || !f.classId} onChange={(e) => setF({ ...f, subjectId: e.target.value })} className={inputCls} aria-label="Subject">
            <option value="">Subject</option>{subjects.map((o) => <option key={o.subjectId} value={o.subjectId}>{o.subject}</option>)}</select>
        </div>
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Quiz title, e.g. Fractions check" className={inputCls} />
        <textarea rows={2} value={f.instructions || ''} onChange={(e) => setF({ ...f, instructions: e.target.value })} placeholder="Instructions (optional)" className={`${inputCls} resize-y`} />
        <div className="grid gap-2 sm:grid-cols-4">
          <label><span className="mb-1 block text-xs font-bold uppercase">Opens</span><input type="datetime-local" value={f.opensAt} onChange={(e) => setF({ ...f, opensAt: e.target.value })} className={inputCls} /></label>
          <label><span className="mb-1 block text-xs font-bold uppercase">Closes</span><input type="datetime-local" value={f.closesAt} onChange={(e) => setF({ ...f, closesAt: e.target.value })} className={inputCls} /></label>
          <label><span className="mb-1 block text-xs font-bold uppercase">Time limit (min)</span><input type="number" min="1" max="300" disabled={locked} value={f.timeLimit || ''} onChange={(e) => setF({ ...f, timeLimit: e.target.value })} placeholder="None" className={inputCls} /></label>
          <label><span className="mb-1 block text-xs font-bold uppercase">Show answers</span>
            <select value={f.showAnswers} onChange={(e) => setF({ ...f, showAnswers: e.target.value })} className={inputCls}>{Object.entries(SHOW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.shuffle} onChange={(e) => setF({ ...f, shuffle: e.target.checked })} /> Shuffle question order for each student</label>

        <div className="space-y-3">
          {f.questions.map((q, i) => (
            <div key={i} className="rounded-lg border border-line p-3 dark:border-slate-700">
              <div className="mb-2 flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-brand text-xs font-black text-white">{i + 1}</span>
                <select disabled={locked} value={q.type} onChange={(e) => { const { text, marks, ...fresh } = newQ(e.target.value); setQ(i, fresh); }} className={`${inputCls} !w-40`} aria-label="Question type">
                  <option value="mcq">Multiple choice</option><option value="truefalse">True / False</option></select>
                <label className="flex items-center gap-1 text-xs font-bold">Marks <input type="number" min="1" max="20" disabled={locked} value={q.marks} onChange={(e) => setQ(i, { marks: e.target.value })} className={`${inputCls} !w-16`} /></label>
                {!locked && <div className="ml-auto flex gap-1">
                  <button disabled={i === 0} onClick={() => moveQ(i, -1)} className="p-1 disabled:opacity-20" aria-label="Move up"><ArrowUp size={14} /></button>
                  <button disabled={i === f.questions.length - 1} onClick={() => moveQ(i, 1)} className="p-1 disabled:opacity-20" aria-label="Move down"><ArrowDown size={14} /></button>
                  <button onClick={() => setF({ ...f, questions: f.questions.filter((_, j) => j !== i) })} className="p-1 text-kpi-red" aria-label="Delete question"><Trash size={14} /></button>
                </div>}
              </div>
              <textarea rows={2} disabled={locked} value={q.text} onChange={(e) => setQ(i, { text: e.target.value })} placeholder="Question" className={`${inputCls} mb-2 resize-y`} />
              <p className="mb-1 text-xs muted">Tick the correct answer.</p>
              {q.options.map((o, k) => (
                <div key={k} className="mb-1 flex items-center gap-2">
                  <button type="button" disabled={locked} onClick={() => setQ(i, { correct: k })} aria-label={`Mark option ${k + 1} correct`}>
                    {q.correct === k ? <CheckCircle size={22} weight="fill" className="text-kpi-green" /> : <Circle size={22} className="text-slate-400" />}</button>
                  {q.type === 'truefalse' ? <span className="font-semibold">{o}</span>
                    : <input disabled={locked} value={o} onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} placeholder={`Option ${k + 1}`} className={inputCls} />}
                </div>
              ))}
              {q.type === 'mcq' && !locked && q.options.length < 6 && <button type="button" onClick={() => setQ(i, { options: [...q.options, ''] })} className="text-xs font-bold text-brand">+ Add option</button>}
            </div>
          ))}
          {!locked && (
            <div className="flex gap-2">
              <button onClick={() => setF({ ...f, questions: [...f.questions, newQ('mcq')] })} className={btn.ghost}><Plus size={16} /> Multiple choice</button>
              <button onClick={() => setF({ ...f, questions: [...f.questions, newQ('truefalse')] })} className={btn.ghost}><Plus size={16} /> True / False</button>
            </div>
          )}
        </div>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <div className="flex justify-end gap-2">
          {!locked && <button disabled={busy} onClick={() => save('draft')} className={btn.ghost}>Save as draft</button>}
          <button disabled={busy || !f.classId || !f.subjectId} onClick={() => save('published')} className={btn.primary}><Lightning size={16} /> {locked ? 'Save' : 'Publish to class'}</button>
        </div>
      </div>
    </div>
  );
}

function Results({ id, onClose }) {
  const [d, setD] = useState(null);
  useEffect(() => { api.results(id).then((r) => r.ok && setD(r.data)); }, [id]);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Quiz results">
      <div className="card mx-auto w-full max-w-3xl p-5">
        <div className="mb-3 flex items-center justify-between"><h3 className="font-black">{d ? `${d.quiz.title} · ${d.quiz.classLabel}` : 'Results'}</h3><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        {!d ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase muted">Students · class average {d.average !== null ? `${d.average}%` : '—'}</p>
              <ul className="divide-y divide-line text-sm dark:divide-slate-800">
                {d.students.map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-1.5">
                    <span>{s.rollNo ? `${s.rollNo}. ` : ''}{s.name}</span>
                    {s.status === 'submitted' ? <b>{s.score}/{s.total}</b> : <span className="text-xs muted">{s.status === 'in_progress' ? 'Taking now' : 'Not started'}</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase muted">Questions · % of students right</p>
              <ul className="space-y-2 text-sm">
                {d.questionStats.map((q) => (
                  <li key={q.n}>
                    <p className="font-semibold">{q.n}. {q.text}</p>
                    <p className="text-xs muted">Answer: {q.correct}</p>
                    <div className="mt-1 flex items-center gap-2"><div className="h-2 flex-1 rounded bg-page dark:bg-slate-800"><div className={`h-2 rounded ${q.percent !== null && q.percent < 50 ? 'bg-kpi-red' : 'bg-kpi-green'}`} style={{ width: `${q.percent || 0}%` }} /></div>
                      <span className="w-20 text-right text-xs font-bold">{q.percent !== null ? `${q.right}/${q.of} (${q.percent}%)` : '—'}</span></div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Academics → Live Quizzes: teachers make auto-graded quizzes; students take them in the app. */
export default function Quizzes() {
  const [options, setOptions] = useState(null);
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null);
  const [results, setResults] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api.list().then((r) => setList(r.ok ? r.data : [])), []);
  useEffect(() => { api.options().then((r) => setOptions(r.ok ? r.data : [])); load(); }, [load]);
  async function edit(q) {
    const r = await api.get(q.id);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setEditing({ ...r.data, opensAt: r.data.opensAt.replace(' ', 'T'), closesAt: r.data.closesAt.replace(' ', 'T'), questions: r.data.items });
  }
  async function remove(q) {
    if (!window.confirm(`Delete the quiz "${q.title}"?${q.attempts ? ' Students\' results will be deleted too.' : ''}`)) return;
    const r = await api.remove(q.id);
    if (r.ok) load(); else setMsg({ ok: false, text: r.data.error });
  }
  if (!options) return <SpinnerGap size={24} className="animate-spin text-brand" />;
  return (
    <div>
      <PageHead group="Academics" title="Live Quizzes">
        <button disabled={!options.length} onClick={() => setEditing({ classId: options[0]?.classId || '', subjectId: options[0]?.subjectId || '', title: '', instructions: '', opensAt: dtLocal(0), closesAt: dtLocal(60), timeLimit: 15, shuffle: true, showAnswers: 'after_close', questions: [newQ('mcq')] })} className={btn.primary}><Plus size={16} /> New quiz</button>
      </PageHead>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {!list ? <SpinnerGap size={22} className="animate-spin text-brand" /> : list.length === 0 ? (
        <div className="card p-8 text-center text-sm muted">No quizzes yet. Make a quick multiple-choice or true/false quiz; students take it in the app and it is marked automatically.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
              <th className="p-3">Quiz</th><th className="p-3">Class</th><th className="p-3">When</th><th className="p-3">Status</th><th className="p-3">Submitted</th><th className="p-3" />
            </tr></thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {list.map((q) => (
                <tr key={q.id}>
                  <td className="p-3"><p className="font-bold">{q.title}</p><p className="text-xs muted">{q.questions} questions · {q.totalMarks} marks{q.timeLimit ? ` · ${q.timeLimit} min` : ''}</p></td>
                  <td className="p-3">{q.classLabel}<p className="text-xs muted">{q.subject}</p></td>
                  <td className="whitespace-nowrap p-3 text-xs">{fmtDT(q.opensAt)}<br />to {fmtDT(q.closesAt)}</td>
                  <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${QUIZ_STATE[q.state][1]}`}>{QUIZ_STATE[q.state][0]}</span></td>
                  <td className="p-3 font-bold">{q.submitted}</td>
                  <td className="whitespace-nowrap p-3 text-right">
                    {q.status === 'published' && <button onClick={() => setResults(q.id)} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label={`Results of ${q.title}`}><ChartBar size={16} /></button>}
                    <button onClick={() => edit(q)} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label={`Edit ${q.title}`}><PencilSimple size={16} /></button>
                    <button onClick={() => remove(q)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label={`Delete ${q.title}`}><Trash size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <Editor options={options} initial={editing} onClose={() => setEditing(null)} onSaved={(q) => { setEditing(null); load(); setMsg({ ok: true, text: q.status === 'published' ? `"${q.title}" is published to ${q.classLabel}.` : `"${q.title}" saved as draft.` }); }} />}
      {results && <Results id={results} onClose={() => setResults(null)} />}
    </div>
  );
}
