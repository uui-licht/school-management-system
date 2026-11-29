import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, SpinnerGap, Plus, Trash, FloppyDisk, PencilLine, ChartBar, CheckCircle, Megaphone, Lightning } from '@phosphor-icons/react';
import { examsApi } from '../../../lib/examsApi';
import { classesApi } from '../../../lib/classesApi';
import { getSession } from '../../../lib/api';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

export default function ExamDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [exam, setExam] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const isPrincipal = getSession()?.role === 'principal';

  const classId = Number(params.get('classId')) || exam?.classes[0]?.id;
  const cls = exam?.classes.find((c) => c.id === classId);

  const load = useCallback(() => examsApi.get(id).then((r) => (r.ok ? setExam(r.data) : setMsg({ ok: false, text: r.data.error }))), [id]);
  useEffect(() => { load(); classesApi.subjects().then((r) => r.ok && setSubjects(r.data)); }, [load]);
  useEffect(() => {
    if (!cls) return;
    setRows(cls.papers.map((p) => ({ subjectId: String(p.subjectId), totalMarks: String(p.totalMarks), passMarks: String(p.passMarks), date: p.date || '', paperId: p.id, entered: p.entered })));
    setDirty(false); setMsg(null);
  }, [cls?.id, exam]); // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (i, k, v) => { setRows((x) => x.map((r, j) => (j === i ? { ...r, [k]: ['totalMarks', 'passMarks'].includes(k) ? v.replace(/\D/g, '').slice(0, 4) : v } : r))); setDirty(true); };

  // Fill papers from the class's assigned subjects (Classes → class page).
  async function fromClassSubjects() {
    const r = await classesApi.get(classId);
    if (!r.ok) return;
    const have = new Set(rows.map((x) => x.subjectId));
    const add = r.data.subjectList.filter((s) => !have.has(String(s.subjectId))).map((s) => ({ subjectId: String(s.subjectId), totalMarks: '100', passMarks: '40', date: '' }));
    if (!add.length) return setMsg({ ok: false, text: r.data.subjectList.length ? 'All class subjects are already listed.' : 'This class has no subjects yet (set them on the class page).' });
    setRows([...rows, ...add]); setDirty(true);
  }

  async function save() {
    setMsg(null); setBusy(true);
    const r = await examsApi.setPapers(id, classId, rows.filter((x) => x.subjectId).map((x) => ({ subjectId: Number(x.subjectId), totalMarks: Number(x.totalMarks), passMarks: Number(x.passMarks), date: x.date || null })));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setMsg({ ok: true, text: 'Papers saved.' });
    load();
  }
  async function togglePublish() {
    const r = await examsApi.publish(id, !exam.published);
    if (r.ok) setExam({ ...exam, published: r.data.published });
  }
  async function del() {
    if (!confirm(`Delete ${exam.name}? All its papers and marks are deleted. This cannot be undone.`)) return;
    const r = await examsApi.remove(id);
    if (r.ok) nav('/erp/academics_exams', { replace: true }); else setMsg({ ok: false, text: r.data.error });
  }

  if (!exam) return msg ? <p className="text-sm font-semibold text-kpi-red">{msg.text}</p> : <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHead group="Exams & Results" title={exam.name}>
        <Link to="/erp/academics_exams" className={btn.ghost}><ArrowLeft size={16} /> All Exams</Link>
        <button onClick={togglePublish} className={exam.published ? btn.ghost : btn.primary}><Megaphone size={16} /> {exam.published ? 'Unpublish results' : 'Publish results'}</button>
      </PageHead>
      <p className="-mt-3 text-sm muted">
        {exam.startDate ? `${fmtDate(exam.startDate)}${exam.endDate ? ` – ${fmtDate(exam.endDate)}` : ''}` : 'No dates set'} ·{' '}
        {exam.published ? <b className="text-kpi-green">Results published</b> : 'Draft: results not published yet'}
      </p>

      {exam.classes.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No classes yet. <Link to="/erp/classes_add" className="font-bold text-brand">Add classes</Link> first.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <aside className="card h-fit p-2">
            {exam.classes.map((c) => (
              <button key={c.id} onClick={() => { if (!dirty || confirm('Discard unsaved changes?')) setParams({ classId: String(c.id) }); }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${c.id === classId ? 'bg-brand font-bold text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                <span>{c.label}</span><span className={`text-xs ${c.id === classId ? 'text-white/80' : 'muted'}`}>{c.papers.length} paper(s)</span>
              </button>
            ))}
          </aside>

          {cls && (
            <section className="card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="text-lg font-black">{cls.label}</h2><p className="text-sm muted">{cls.students} student(s)</p></div>
                {cls.papers.length > 0 && <Link to={`/erp/exams/${id}/results?classId=${cls.id}`} className={btn.primary}><ChartBar size={16} /> Results</Link>}
              </div>

              <div className="space-y-2">
                {rows.length > 0 && (
                  <div className="hidden grid-cols-[2fr_90px_90px_140px_1fr_36px] gap-2 text-[11px] font-bold uppercase muted md:grid">
                    <span>Subject</span><span>Total</span><span>Pass</span><span>Date</span><span>Marks</span><span />
                  </div>
                )}
                {rows.map((r, i) => (
                  <div key={i} className="grid gap-2 md:grid-cols-[minmax(0,2fr)_72px_72px_132px_minmax(0,1.4fr)_36px] md:items-center">
                    <select value={r.subjectId} onChange={(e) => upd(i, 'subjectId', e.target.value)} className={inputCls} aria-label="Subject">
                      <option value="">Select subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                    <input value={r.totalMarks} onChange={(e) => upd(i, 'totalMarks', e.target.value)} inputMode="numeric" className={inputCls} aria-label="Total marks" />
                    <input value={r.passMarks} onChange={(e) => upd(i, 'passMarks', e.target.value)} inputMode="numeric" className={inputCls} aria-label="Pass marks" />
                    <input type="date" value={r.date} onChange={(e) => upd(i, 'date', e.target.value)} className={inputCls} aria-label="Paper date" />
                    {r.paperId && !dirty ? (
                      <Link to={`/erp/exams/${id}/papers/${r.paperId}`} className={`${btn.ghost} justify-center px-3 py-1.5 text-xs`}>
                        <PencilLine size={14} /> Marks {r.entered}/{cls.students}
                      </Link>
                    ) : <span className="text-xs muted">{r.paperId ? 'Save first' : 'New'}</span>}
                    <button onClick={() => { setRows(rows.filter((_, j) => j !== i)); setDirty(true); }} className={`${btn.ghost} px-2`} aria-label="Remove paper"><Trash size={16} /></button>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button onClick={fromClassSubjects} className={btn.ghost}><Lightning size={16} /> Add class subjects</button>
                  <button onClick={() => { setRows([...rows, { subjectId: '', totalMarks: '100', passMarks: '40', date: '' }]); setDirty(true); }} className={btn.ghost}><Plus size={16} /> Add paper</button>
                </div>
                <div className="flex items-center gap-3">
                  {msg && <span className={`flex items-center gap-1 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={16} weight="fill" />}{msg.text}</span>}
                  <button onClick={save} disabled={!dirty || busy} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save papers</button>
                </div>
              </div>
              <p className="mt-2 text-xs muted">Removing a paper deletes the marks entered for it.</p>
            </section>
          )}
        </div>
      )}

      {isPrincipal && (
        <section className="card p-5">
          <h3 className="text-sm font-black uppercase tracking-wide text-kpi-red">Delete exam</h3>
          <p className="mt-1 text-sm muted">Deletes all papers and marks of this exam.</p>
          <button onClick={del} className={`${btn.danger} mt-3`}><Trash size={16} /> Delete {exam.name}</button>
        </section>
      )}
    </div>
  );
}
