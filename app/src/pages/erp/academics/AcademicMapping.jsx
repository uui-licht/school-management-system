import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SpinnerGap, CheckSquare, Square } from '@phosphor-icons/react';
import { syllabusApi } from '../../../lib/syllabusApi';
import { PageHead, inputCls } from '../students/common';

/** Academics → Academic Mapping: classes × subjects, with the teacher for each. Same data as each class page's subjects. */
export default function AcademicMapping() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { syllabusApi.mapping().then((r) => (r.ok ? setD(r.data) : setMsg({ ok: false, text: r.data.error }))); }, []);
  if (!d) return msg ? <p className="text-sm font-semibold text-kpi-red">{msg.text}</p> : <SpinnerGap size={24} className="animate-spin text-brand" />;
  const link = (c, s) => d.links.find((l) => l.classId === c && l.subjectId === s);

  async function set(c, s, taught, teacherId) {
    const cur = link(c.id, s.id);
    if (!taught && cur && !window.confirm(`Remove ${s.name} from ${c.label}? Its timetable lessons are removed too${cur.topics ? ` (its ${cur.topics} planned topics are kept)` : ''}.`)) return;
    setBusy(`${c.id}|${s.id}`);
    const r = await syllabusApi.setMapping({ classId: c.id, subjectId: s.id, taught, teacherId: teacherId || null });
    setBusy('');
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setD((x) => ({ ...x, links: taught
      ? [...x.links.filter((l) => !(l.classId === c.id && l.subjectId === s.id)), { classId: c.id, subjectId: s.id, teacherId: teacherId || null, periodsPerWeek: cur?.periodsPerWeek || 0, topics: cur?.topics || 0 }]
      : x.links.filter((l) => !(l.classId === c.id && l.subjectId === s.id)) }));
    setMsg({ ok: true, text: `${c.label}: ${s.name} ${taught ? 'saved' : 'removed'}.` });
  }

  if (!d.classes.length || !d.subjects.length) {
    return (
      <div><PageHead group="Academics" title="Academic Mapping" />
        <div className="card p-8 text-center text-sm muted">First add {!d.classes.length ? <Link to="/erp/classes_add" className="font-bold text-brand">classes</Link> : null}{!d.classes.length && !d.subjects.length ? ' and ' : ''}{!d.subjects.length ? <Link to="/erp/academics_subjects" className="font-bold text-brand">subjects</Link> : null}.</div>
      </div>
    );
  }
  const teacherName = (id) => d.teachers.find((t) => t.id === id)?.name;
  return (
    <div>
      <PageHead group="Academics" title="Academic Mapping" />
      <p className="mb-3 text-sm muted">Tick the subjects each class takes and choose the teacher. Periods per week and the timetable are set on each class page.</p>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line dark:border-slate-800">
            <th className="sticky left-0 z-10 bg-white p-3 text-left text-xs uppercase muted dark:bg-slate-900">Class</th>
            {d.subjects.map((s) => <th key={s.id} className="min-w-[150px] p-3 text-left text-xs uppercase">{s.name}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-line dark:divide-slate-800">
            {d.classes.map((c) => (
              <tr key={c.id}>
                <td className="sticky left-0 z-10 whitespace-nowrap bg-white p-3 font-bold dark:bg-slate-900"><Link to={`/erp/classes/${c.id}`} className="hover:text-brand">{c.label}</Link></td>
                {d.subjects.map((s) => {
                  const l = link(c.id, s.id);
                  const k = `${c.id}|${s.id}`;
                  return (
                    <td key={s.id} className={`p-2 align-top ${l ? 'bg-brand/5' : ''}`}>
                      <button disabled={busy === k} onClick={() => set(c, s, !l, l?.teacherId)} className="mb-1 flex items-center gap-1 text-xs font-bold" aria-label={`${s.name} for ${c.label}: ${l ? 'taught' : 'not taught'}`}>
                        {l ? <CheckSquare size={18} weight="fill" className="text-brand" /> : <Square size={18} className="text-slate-400" />}{l ? 'Taught' : 'Not taught'}
                      </button>
                      {l && (
                        <select value={l.teacherId || ''} onChange={(e) => set(c, s, true, e.target.value ? Number(e.target.value) : null)} className={`${inputCls} !py-1 text-xs`} aria-label={`Teacher for ${s.name}, ${c.label}`} title={teacherName(l.teacherId) || 'No teacher'}>
                          <option value="">No teacher</option>{d.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
