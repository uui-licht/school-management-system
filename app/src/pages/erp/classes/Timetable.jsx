import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Printer, SpinnerGap, X, Plus, Trash, FloppyDisk, Coffee, WarningCircle } from '@phosphor-icons/react';
import { classesApi } from '../../../lib/classesApi';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, btn, inputCls } from '../students/common';

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Distinct soft colours per subject so the grid is easy to read.
const PALETTE = ['#DBEAFE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#E0E7FF', '#CCFBF1', '#FFE4E6', '#EDE9FE', '#FEF9C3', '#E0F2FE'];

/** Bell schedule editor (the school's daily periods). */
function BellSchedule({ periods, onClose, onSaved }) {
  const [rows, setRows] = useState(periods.length ? periods.map((p) => ({ ...p })) : [
    { label: 'Period 1', start: '08:00', end: '08:40', isBreak: false },
    { label: 'Period 2', start: '08:40', end: '09:20', isBreak: false },
    { label: 'Period 3', start: '09:20', end: '10:00', isBreak: false },
    { label: 'Break', start: '10:00', end: '10:30', isBreak: true },
    { label: 'Period 4', start: '10:30', end: '11:10', isBreak: false },
    { label: 'Period 5', start: '11:10', end: '11:50', isBreak: false },
    { label: 'Period 6', start: '11:50', end: '12:30', isBreak: false },
  ]);
  const [error, setError] = useState('');
  const upd = (i, k, v) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  function addRow() {
    const last = rows[rows.length - 1];
    const [h, m] = (last?.end || '08:00').split(':').map(Number);
    const t = h * 60 + m + 40;
    const end = `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    setRows([...rows, { label: `Period ${rows.filter((r) => !r.isBreak).length + 1}`, start: last?.end || '08:00', end, isBreak: false }]);
  }
  async function save() {
    const r = await classesApi.savePeriods(rows);
    if (!r.ok) return setError(r.data.error);
    onSaved(r.data);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Bell schedule">
      <div className="card w-full max-w-xl space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">Bell schedule (every school day)</h3><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="space-y-2">
          {rows.map((p, i) => (
            <div key={i} className="grid grid-cols-[1fr_95px_95px_auto_auto] items-center gap-2">
              <input value={p.label} onChange={(e) => upd(i, 'label', e.target.value)} className={inputCls} aria-label="Label" />
              <input type="time" value={p.start} onChange={(e) => upd(i, 'start', e.target.value)} className={inputCls} aria-label="Start" />
              <input type="time" value={p.end} onChange={(e) => upd(i, 'end', e.target.value)} className={inputCls} aria-label="End" />
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={p.isBreak} onChange={(e) => upd(i, 'isBreak', e.target.checked)} /> Break</label>
              <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className={`${btn.ghost} px-2`} aria-label="Remove"><Trash size={14} /></button>
            </div>
          ))}
        </div>
        <button onClick={addRow} className={btn.ghost}><Plus size={16} /> Add period</button>
        <p className="text-xs muted">Removing a period, or turning it into a break, removes lessons already placed in it.</p>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button onClick={save} className={`${btn.primary} w-full justify-center`}><FloppyDisk size={16} /> Save bell schedule</button>
      </div>
    </div>
  );
}

export default function Timetable() {
  const me = useCurrentSchool();
  const [params, setParams] = useSearchParams();
  const classId = params.get('classId') || '';
  const [classes, setClasses] = useState(null);
  const [data, setData] = useState(null);         // timetable payload
  const [detail, setDetail] = useState(null);     // class subjects (for the picker)
  const [cell, setCell] = useState(null);         // {day, periodIdx, subjectId, teacherId}
  const [error, setError] = useState('');
  const [bell, setBell] = useState(false);
  const [periods, setPeriods] = useState(null);

  useEffect(() => {
    classesApi.list().then((r) => setClasses(r.ok ? r.data : []));
    classesApi.periods().then((r) => r.ok && setPeriods(r.data.periods));
  }, []);
  const load = useCallback(() => {
    if (!classId) { setData(null); return; }
    setData(null);
    classesApi.timetable(classId).then((r) => setData(r.ok ? r.data : null));
    classesApi.get(classId).then((r) => setDetail(r.ok ? r.data : null));
  }, [classId]);
  useEffect(() => { load(); }, [load]);

  const color = (subjectId) => {
    const ids = (detail?.subjectList || []).map((s) => s.subjectId);
    return PALETTE[Math.max(0, ids.indexOf(subjectId)) % PALETTE.length];
  };
  const entry = (day, idx) => data?.entries.find((e) => e.day === day && e.periodIdx === idx);

  function open(day, p) {
    const e = entry(day, p.idx);
    setError('');
    setCell({ day, periodIdx: p.idx, label: `${data.days[day - 1]} · ${p.label} (${p.start}–${p.end})`, subjectId: e ? String(e.subjectId) : '', teacherId: e?.teacherId ? String(e.teacherId) : '' });
  }
  function pickSubject(subjectId) {
    const s = detail?.subjectList.find((x) => String(x.subjectId) === subjectId);
    setCell({ ...cell, subjectId, teacherId: s?.teacherId ? String(s.teacherId) : '' });
  }
  async function saveCell(clear = false) {
    const r = await classesApi.setCell(classId, { day: cell.day, periodIdx: cell.periodIdx, subjectId: clear ? null : Number(cell.subjectId) || null, teacherId: Number(cell.teacherId) || null });
    if (!r.ok) return setError(r.data.error);
    setCell(null); load();
  }

  const teacherOptions = () => {
    const seen = new Map();
    for (const s of detail?.subjectList || []) if (s.teacherId) seen.set(s.teacherId, s.teacherName);
    return [...seen.entries()];
  };
  const noPeriods = periods && periods.length === 0;

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group="Classes" title="Timetable">
        <select value={classId} onChange={(e) => setParams(e.target.value ? { classId: e.target.value } : {})} className={`${inputCls} sm:!w-52`} aria-label="Class">
          <option value="">Select class</option>{(classes || []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button onClick={() => setBell(true)} className={btn.ghost}><Clock size={16} /> Bell schedule</button>
        {data && <button onClick={() => window.print()} className={btn.ghost}><Printer size={16} /> Print</button>}
      </PageHead>

      {classes?.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No classes yet. <Link to="/erp/classes_add" className="font-bold text-brand">Add a class</Link> first.</p>
      ) : noPeriods ? (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <Clock size={36} className="text-brand" />
          <p className="font-bold">Set up the bell schedule first</p>
          <p className="text-sm muted">The school's periods (times and breaks) are shared by every class.</p>
          <button onClick={() => setBell(true)} className={`${btn.primary} mt-2`}><Clock size={16} /> Set bell schedule</button>
        </div>
      ) : !classId ? (
        <p className="card p-10 text-center text-sm muted">Select a class to see or edit its weekly timetable.</p>
      ) : !data ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : (
        <>
          {detail?.subjectList.length === 0 && (
            <p className="mb-3 flex items-center gap-2 text-sm text-[#B7791F]"><WarningCircle size={18} /> This class has no subjects yet. <Link to={`/erp/classes/${classId}`} className="font-bold text-brand">Assign subjects</Link></p>
          )}
          <div className="print-area card overflow-x-auto p-3">
            <p className="mb-2 px-1 font-black">{me.schoolName} · {data.class.label} · Timetable{data.class.classTeacher ? ` · Class teacher: ${data.class.classTeacher.name}` : ''}</p>
            <table className="w-full min-w-[900px] border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="w-16 p-1 text-left muted">Day</th>
                  {data.periods.map((p) => (
                    <th key={p.idx} className={`p-1 text-center ${p.isBreak ? 'w-12' : ''}`}>
                      <p className="font-bold">{p.label}</p><p className="font-normal muted">{p.start}–{p.end}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.days.map((d, di) => (
                  <tr key={d}>
                    <td className="p-1 font-bold">{DAY_SHORT[di]}</td>
                    {data.periods.map((p) => {
                      if (p.isBreak) return <td key={p.idx} className="rounded-md bg-slate-100 text-center align-middle muted dark:bg-slate-800"><Coffee size={14} className="inline" /></td>;
                      const e = entry(di + 1, p.idx);
                      return (
                        <td key={p.idx} className="p-0">
                          <button
                            onClick={() => open(di + 1, p)}
                            className={`h-14 w-full rounded-md border p-1 text-left ${e ? 'border-transparent' : 'border-dashed border-slate-300 hover:border-brand dark:border-slate-700'}`}
                            style={e ? { background: color(e.subjectId), color: '#0B1B3F' } : undefined}
                            aria-label={`${d} ${p.label}${e ? `: ${e.subject}` : ': empty'}`}
                          >
                            {e ? (<><p className="truncate font-bold">{e.subject}</p><p className="truncate opacity-70">{e.teacher || 'No teacher'}</p></>) : <span className="no-print muted">+</span>}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detail?.subjectList.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {detail.subjectList.map((s) => (
                <span key={s.subjectId} className="rounded-full px-2.5 py-1 font-semibold text-brand-navy" style={{ background: color(s.subjectId) }}>
                  {s.name}: {s.scheduled}/{s.periodsPerWeek}
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {cell && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-label="Lesson">
          <div className="card w-full max-w-sm space-y-3 p-5">
            <div className="flex items-center justify-between"><h3 className="text-sm font-black">{cell.label}</h3><button onClick={() => setCell(null)} aria-label="Close"><X size={18} /></button></div>
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Subject</span>
              <select value={cell.subjectId} onChange={(e) => pickSubject(e.target.value)} className={inputCls}>
                <option value="">Select subject</option>
                {(detail?.subjectList || []).map((s) => <option key={s.subjectId} value={s.subjectId}>{s.name} ({s.scheduled}/{s.periodsPerWeek})</option>)}
              </select></label>
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Teacher</span>
              <select value={cell.teacherId} onChange={(e) => setCell({ ...cell, teacherId: e.target.value })} className={inputCls}>
                <option value="">No teacher</option>
                {teacherOptions().map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select></label>
            {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
            <div className="flex gap-2">
              {entry(cell.day, cell.periodIdx) && <button onClick={() => saveCell(true)} className={`${btn.danger} flex-1 justify-center`}><Trash size={16} /> Clear</button>}
              <button onClick={() => saveCell(false)} disabled={!cell.subjectId} className={`${btn.primary} flex-1 justify-center`}><FloppyDisk size={16} /> Save</button>
            </div>
          </div>
        </div>
      )}

      {bell && (
        <BellSchedule
          periods={periods || []}
          onClose={() => setBell(false)}
          onSaved={(d) => { setPeriods(d.periods); setBell(false); if (d.removedLessons) setError(''); load(); }}
        />
      )}
    </div>
  );
}
