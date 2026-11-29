import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PencilSimple, ArrowLeft, SpinnerGap, Plus, Trash, FloppyDisk, Table, CheckCircle, Users } from '@phosphor-icons/react';
import { classesApi } from '../../../lib/classesApi';
import { staffApi } from '../../../lib/staffApi';
import { getSession } from '../../../lib/api';
import { PageHead, btn, inputCls } from '../students/common';

export default function ClassDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const isPrincipal = getSession()?.role === 'principal';
  const [c, setC] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => classesApi.get(id).then((r) => {
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setC(r.data);
    setRows(r.data.subjectList.map((s) => ({ subjectId: String(s.subjectId), teacherId: s.teacherId ? String(s.teacherId) : '', periodsPerWeek: String(s.periodsPerWeek), scheduled: s.scheduled })));
    setDirty(false);
  }), [id]);
  useEffect(() => {
    load();
    classesApi.subjects().then((r) => r.ok && setSubjects(r.data));
    staffApi.list({ status: 'active', type: 'teacher' }).then((r) => r.ok && setTeachers(r.data.items));
  }, [load]);

  const upd = (i, k, v) => { setRows((x) => x.map((r, j) => (j === i ? { ...r, [k]: k === 'periodsPerWeek' ? v.replace(/\D/g, '').slice(0, 2) : v } : r))); setDirty(true); };
  async function saveSubjects() {
    setMsg(null);
    const items = rows.filter((r) => r.subjectId).map((r) => ({ subjectId: Number(r.subjectId), teacherId: r.teacherId ? Number(r.teacherId) : null, periodsPerWeek: Number(r.periodsPerWeek || 0) }));
    setBusy(true);
    const r = await classesApi.setSubjects(id, items);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setMsg({ ok: true, text: 'Subjects saved.' });
    load();
  }
  async function del() {
    if (!confirm(`Delete ${c.label}? Its subjects and timetable are removed. Students are not affected.`)) return;
    const r = await classesApi.remove(id);
    if (r.ok) nav('/erp/classes_all', { replace: true }); else setMsg({ ok: false, text: r.data.error });
  }

  if (!c) return msg ? <p className="text-sm font-semibold text-kpi-red">{msg.text}</p> : <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;
  const total = rows.reduce((a, r) => a + Number(r.periodsPerWeek || 0), 0);
  const studentsLink = `/erp/students_directory`;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHead group="Classes" title={c.label}>
        <Link to="/erp/classes_all" className={btn.ghost}><ArrowLeft size={16} /> All Classes</Link>
        <Link to={`/erp/classes_timetable?classId=${id}`} className={btn.ghost}><Table size={16} /> Timetable</Link>
        <Link to={`/erp/classes/${id}/edit`} className={btn.primary}><PencilSimple size={16} /> Edit</Link>
      </PageHead>

      <section className="card grid gap-4 p-5 sm:grid-cols-4">
        {[['Class teacher', c.classTeacher?.name || '—'], ['Room', c.room || '—'], ['Students', `${c.students}${c.capacity ? ` / ${c.capacity}` : ''}`], ['Lessons per week', c.lessons]].map(([k, v]) => (
          <div key={k}><p className="text-[11px] font-bold uppercase tracking-wide muted">{k}</p><p className="mt-0.5 text-lg font-black">{v}</p></div>
        ))}
        <Link to={studentsLink} className="flex items-center gap-1 text-xs font-bold text-brand sm:col-span-4"><Users size={14} /> See students in the Student Register (filter by {c.className})</Link>
      </section>

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-black">Subjects</h2>
            <p className="text-sm muted">Who teaches each subject in this class and how many periods a week. Used by the timetable.</p>
          </div>
          <p className="text-sm">Total: <b>{total}</b> periods/week</p>
        </div>
        {subjects.length === 0 ? (
          <p className="text-sm muted">No subjects yet. <Link to="/erp/academics_subjects" className="font-bold text-brand">Add subjects</Link> first.</p>
        ) : (
          <>
            <div className="space-y-2">
              <div className="hidden grid-cols-[2fr_2fr_110px_90px_40px] gap-2 text-[11px] font-bold uppercase muted sm:grid">
                <span>Subject</span><span>Teacher</span><span>Periods/week</span><span>Scheduled</span><span />
              </div>
              {rows.map((r, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[2fr_2fr_110px_90px_40px] sm:items-center">
                  <select value={r.subjectId} onChange={(e) => upd(i, 'subjectId', e.target.value)} className={inputCls} aria-label="Subject">
                    <option value="">Select subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <select value={r.teacherId} onChange={(e) => upd(i, 'teacherId', e.target.value)} className={inputCls} aria-label="Teacher">
                    <option value="">No teacher yet</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <input value={r.periodsPerWeek} onChange={(e) => upd(i, 'periodsPerWeek', e.target.value)} inputMode="numeric" className={inputCls} aria-label="Periods per week" />
                  <span className={`text-sm ${r.scheduled !== undefined && Number(r.periodsPerWeek) && r.scheduled < Number(r.periodsPerWeek) ? 'font-bold text-[#B7791F]' : 'muted'}`}>
                    {r.scheduled !== undefined ? `${r.scheduled} / ${r.periodsPerWeek || 0}` : '—'}
                  </span>
                  <button onClick={() => { setRows((x) => x.filter((_, j) => j !== i)); setDirty(true); }} className={`${btn.ghost} px-2`} aria-label="Remove subject"><Trash size={16} /></button>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button onClick={() => { setRows((x) => [...x, { subjectId: '', teacherId: '', periodsPerWeek: '5' }]); setDirty(true); }} className={btn.ghost}><Plus size={16} /> Add subject</button>
              <div className="flex items-center gap-3">
                {msg && <span className={`flex items-center gap-1 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={16} weight="fill" />}{msg.text}</span>}
                <button onClick={saveSubjects} disabled={!dirty || busy} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save subjects</button>
              </div>
            </div>
            <p className="mt-2 text-xs muted">Removing a subject also removes its lessons from this class's timetable.</p>
          </>
        )}
      </section>

      {isPrincipal && (
        <section className="card p-5">
          <h3 className="text-sm font-black uppercase tracking-wide text-kpi-red">Delete class</h3>
          <p className="mt-1 text-sm muted">Removes this class's subjects and timetable. Students are not deleted.</p>
          <button onClick={del} className={`${btn.danger} mt-3`}><Trash size={16} /> Delete {c.label}</button>
        </section>
      )}
    </div>
  );
}
