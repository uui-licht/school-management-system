import { useCallback, useEffect, useState } from 'react';
import { SpinnerGap, ArrowLeft, CheckCircle, Circle } from '@phosphor-icons/react';
import { syllabusApi, PROGRESS_STATUS } from '../../../lib/syllabusApi';
import { localToday } from '../../../lib/financeApi';
import { PageHead, inputCls, fmtDate } from '../students/common';

function Topics({ pair, onBack }) {
  const [topics, setTopics] = useState(null);
  const [date, setDate] = useState(localToday());
  const [msg, setMsg] = useState('');
  const load = useCallback(() => syllabusApi.topics(pair.classId, pair.subjectId).then((r) => setTopics(r.ok ? r.data : [])), [pair]);
  useEffect(() => { load(); }, [load]);
  async function toggle(t) {
    const r = await syllabusApi.mark(t.id, !t.coveredOn, date);
    if (!r.ok) return setMsg(r.data.error);
    setTopics((x) => x.map((y) => (y.id === t.id ? r.data : y)));
  }
  const today = localToday();
  const done = topics?.filter((t) => t.coveredOn).length || 0;
  return (
    <div>
      <button onClick={onBack} className="mb-2 flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={14} /> All classes</button>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div><h2 className="text-xl font-black">{pair.classLabel} · {pair.subject}</h2><p className="text-sm muted">{done} of {topics?.length || 0} topics taught{pair.teacher ? ` · ${pair.teacher}` : ''}</p></div>
        <label className="text-xs font-bold uppercase">Date taught<input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-1 sm:!w-44`} /></label>
      </div>
      {msg && <p className="mb-2 text-sm font-semibold text-kpi-red">{msg}</p>}
      {!topics ? <SpinnerGap size={22} className="animate-spin text-brand" /> : topics.length === 0 ? <div className="card p-8 text-center text-sm muted">No topics planned yet (Curriculum Timeline).</div> : (
        <ul className="card divide-y divide-line dark:divide-slate-800">
          {topics.map((t, i) => {
            const late = !t.coveredOn && t.plannedTo && t.plannedTo < today;
            return (
              <li key={t.id}>
                {t.unit && t.unit !== topics[i - 1]?.unit && <p className="bg-page px-4 py-1.5 text-xs font-black uppercase text-brand dark:bg-slate-800">{t.unit}</p>}
                <button onClick={() => toggle(t)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-page dark:hover:bg-slate-800">
                  {t.coveredOn ? <CheckCircle size={22} weight="fill" className="shrink-0 text-kpi-green" /> : <Circle size={22} className="shrink-0 text-slate-400" />}
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold ${t.coveredOn ? 'muted line-through' : ''}`}>{t.title}</p>
                    <p className="text-xs muted">
                      {t.plannedFrom ? `Planned ${fmtDate(t.plannedFrom)}${t.plannedTo !== t.plannedFrom ? ` – ${fmtDate(t.plannedTo)}` : ''}` : 'No planned date'}
                      {t.coveredOn ? ` · taught ${fmtDate(t.coveredOn)}${t.coveredBy ? ` by ${t.coveredBy}` : ''}` : ''}
                    </p>
                  </div>
                  {late && <span className="shrink-0 rounded-full bg-[#FDE2E4] px-2 py-0.5 text-[10px] font-bold uppercase text-kpi-red">Overdue</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Academics → Syllabus Progress: how much of each class-subject plan is taught, and who is behind. */
export default function SyllabusProgress() {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('');
  const load = useCallback(() => syllabusApi.progress().then((r) => setRows(r.ok ? r.data : [])), []);
  useEffect(() => { load(); }, [load]);
  if (open) return <div><PageHead group="Academics" title="Syllabus Progress" /><Topics pair={open} onBack={() => { setOpen(null); load(); }} /></div>;
  const shown = (rows || []).filter((r) => !filter || r.status === filter);
  const count = (s) => (rows || []).filter((r) => r.status === s).length;
  return (
    <div>
      <PageHead group="Academics" title="Syllabus Progress" />
      {rows && (
        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          {Object.entries(PROGRESS_STATUS).map(([k, [l, tone]]) => (
            <button key={k} onClick={() => setFilter(filter === k ? '' : k)} className={`card p-3 text-left ${filter === k ? 'ring-2 ring-brand' : ''}`}>
              <p className="text-xs font-bold uppercase muted">{l}</p><p className={`text-2xl font-black ${tone.split(' ')[1]}`}>{count(k)}</p>
            </button>
          ))}
        </div>
      )}
      {!rows ? <SpinnerGap size={22} className="animate-spin text-brand" /> : rows.length === 0 ? (
        <div className="card p-8 text-center text-sm muted">No classes to show. Teachers see the classes and subjects they teach; subjects are linked to classes in Academic Mapping.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
              <th className="p-3">Class</th><th className="p-3">Subject</th><th className="p-3">Teacher</th><th className="p-3">Progress</th><th className="p-3">Status</th><th className="p-3">Last taught</th>
            </tr></thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {shown.map((r) => (
                <tr key={`${r.classId}|${r.subjectId}`} onClick={() => setOpen(r)} className="cursor-pointer hover:bg-page dark:hover:bg-slate-800">
                  <td className="p-3 font-bold">{r.classLabel}</td><td className="p-3">{r.subject}</td><td className="p-3 text-xs">{r.teacher || '—'}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-28 rounded bg-page dark:bg-slate-800"><div className="h-2 rounded bg-brand" style={{ width: `${r.percent}%` }} /></div>
                      <span className="text-xs font-bold">{r.covered}/{r.total}</span>
                    </div>
                    {r.status === 'behind' && <p className="text-[11px] text-kpi-red">{r.behindBy} topic{r.behindBy > 1 ? 's' : ''} behind plan</p>}
                  </td>
                  <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${PROGRESS_STATUS[r.status][1]}`}>{PROGRESS_STATUS[r.status][0]}</span></td>
                  <td className="p-3 text-xs">{r.lastTaught ? fmtDate(r.lastTaught) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
