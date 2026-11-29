import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, SpinnerGap, Trash, PencilSimple, ArrowUp, ArrowDown, X, Copy, ListPlus, CheckCircle } from '@phosphor-icons/react';
import { syllabusApi } from '../../../lib/syllabusApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const ym = (d) => d?.slice(0, 7);
const monthName = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
function monthsBetween(a, b) {
  const out = []; let [y, m] = a.split('-').map(Number); const [ey, em] = b.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } if (out.length > 24) break; }
  return out;
}

/** Pick a class & subject (shared by Timeline and Progress). */
export function PairPicker({ pairs, value, onChange }) {
  const classes = [...new Map(pairs.map((p) => [p.classId, p.classLabel])).entries()];
  const subjects = pairs.filter((p) => p.classId === value.classId);
  return (
    <div className="flex flex-wrap gap-2">
      <select value={value.classId || ''} onChange={(e) => { const c = Number(e.target.value); const first = pairs.find((p) => p.classId === c); onChange({ classId: c, subjectId: first?.subjectId || null }); }} className={`${inputCls} sm:!w-48`} aria-label="Class">
        <option value="">Select class</option>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
      </select>
      <select value={value.subjectId || ''} disabled={!value.classId} onChange={(e) => onChange({ ...value, subjectId: Number(e.target.value) })} className={`${inputCls} sm:!w-48`} aria-label="Subject">
        <option value="">Select subject</option>{subjects.map((p) => <option key={p.subjectId} value={p.subjectId}>{p.subject}</option>)}
      </select>
    </div>
  );
}

function TopicForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    const body = { unit: f.unit, title: f.title, plannedFrom: f.plannedFrom || null, plannedTo: f.plannedTo || null };
    const r = await syllabusApi.updateTopic(f.id, body);
    if (!r.ok) return setError(r.data.error);
    onSaved();
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Edit topic">
      <form onSubmit={save} className="card w-full max-w-md space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">Edit topic</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <input value={f.unit || ''} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="Unit / chapter (optional)" className={inputCls} />
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Topic" className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <label><span className="mb-1 block text-xs font-bold uppercase">From</span><input type="date" value={f.plannedFrom || ''} onChange={(e) => setF({ ...f, plannedFrom: e.target.value })} className={inputCls} /></label>
          <label><span className="mb-1 block text-xs font-bold uppercase">To</span><input type="date" value={f.plannedTo || ''} min={f.plannedFrom || undefined} onChange={(e) => setF({ ...f, plannedTo: e.target.value })} className={inputCls} /></label>
        </div>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button className={`${btn.primary} w-full justify-center`}>Save</button>
      </form>
    </div>
  );
}

/** Academics → Curriculum Timeline: the planned syllabus (units and topics with dates) per class & subject. */
export default function CurriculumTimeline() {
  const [pairs, setPairs] = useState(null);
  const [sel, setSel] = useState({ classId: null, subjectId: null });
  const [topics, setTopics] = useState(null);
  const [add, setAdd] = useState({ unit: '', title: '', plannedFrom: '', plannedTo: '' });
  const [bulk, setBulk] = useState(null);
  const [copyFrom, setCopyFrom] = useState('');
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { syllabusApi.pairs().then((r) => { if (r.ok) { setPairs(r.data); if (r.data[0]) setSel({ classId: r.data[0].classId, subjectId: r.data[0].subjectId }); } }); }, []);
  const load = useCallback(() => { if (sel.classId && sel.subjectId) syllabusApi.topics(sel.classId, sel.subjectId).then((r) => setTopics(r.ok ? r.data : [])); }, [sel]);
  useEffect(() => { setTopics(null); setMsg(null); load(); }, [load]);

  const months = useMemo(() => {
    const dated = (topics || []).filter((t) => t.plannedFrom);
    if (!dated.length) return [];
    return monthsBetween(ym(dated.reduce((a, t) => (t.plannedFrom < a ? t.plannedFrom : a), dated[0].plannedFrom)), ym(dated.reduce((a, t) => (t.plannedTo > a ? t.plannedTo : a), dated[0].plannedTo)));
  }, [topics]);

  if (!pairs) return <SpinnerGap size={24} className="animate-spin text-brand" />;
  const pair = pairs.find((p) => p.classId === sel.classId && p.subjectId === sel.subjectId);
  const others = pairs.filter((p) => p.subjectId === sel.subjectId && p.classId !== sel.classId);

  async function addOne(e) {
    e.preventDefault();
    const r = await syllabusApi.addTopics(sel.classId, sel.subjectId, [{ ...add, plannedFrom: add.plannedFrom || null, plannedTo: add.plannedTo || add.plannedFrom || null }]);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setAdd({ unit: add.unit, title: '', plannedFrom: add.plannedTo ? '' : add.plannedFrom, plannedTo: '' });
    load();
  }
  // Bulk: one topic per line; "Unit name: topic" or "Unit name | topic" sets the unit.
  async function addBulk() {
    const items = bulk.text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = /^(.+?)\s*[|:]\s*(.+)$/.exec(l);
      return m ? { unit: m[1], title: m[2] } : { unit: bulk.unit || null, title: l };
    });
    const r = await syllabusApi.addTopics(sel.classId, sel.subjectId, items);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setBulk(null); setMsg({ ok: true, text: `Added ${r.data.added} topics. Set their dates with the pencil button.` }); load();
  }
  async function move(i, d) {
    const ids = topics.map((t) => t.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    const r = await syllabusApi.order(sel.classId, sel.subjectId, ids);
    if (r.ok) load();
  }
  async function remove(t) {
    if (!window.confirm(`Delete the topic "${t.title}"?`)) return;
    const r = await syllabusApi.removeTopic(t.id); if (r.ok) load();
  }
  async function copy() {
    const [classId, subjectId] = copyFrom.split('|').map(Number);
    const r = await syllabusApi.copy({ classId, subjectId }, sel);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setCopyFrom(''); setMsg({ ok: true, text: `Copied ${r.data.copied} topics.` }); load();
  }

  return (
    <div>
      <PageHead group="Academics" title="Curriculum Timeline"><PairPicker pairs={pairs} value={sel} onChange={setSel} /></PageHead>
      {!pairs.length && <div className="card p-8 text-center text-sm muted">No class takes any subject yet. Set them up in Academic Mapping.</div>}
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {pair && (
        <>
          <form onSubmit={addOne} className="card mb-4 grid gap-2 p-3 md:grid-cols-[1fr_2fr_150px_150px_auto] md:items-end">
            <label><span className="mb-1 block text-xs font-bold uppercase">Unit / chapter</span><input value={add.unit} onChange={(e) => setAdd({ ...add, unit: e.target.value })} placeholder="e.g. Unit 3: Fractions" className={inputCls} /></label>
            <label><span className="mb-1 block text-xs font-bold uppercase">Topic</span><input value={add.title} onChange={(e) => setAdd({ ...add, title: e.target.value })} placeholder="e.g. Adding fractions" className={inputCls} /></label>
            <label><span className="mb-1 block text-xs font-bold uppercase">From</span><input type="date" value={add.plannedFrom} onChange={(e) => setAdd({ ...add, plannedFrom: e.target.value })} className={inputCls} /></label>
            <label><span className="mb-1 block text-xs font-bold uppercase">To</span><input type="date" value={add.plannedTo} min={add.plannedFrom || undefined} onChange={(e) => setAdd({ ...add, plannedTo: e.target.value })} className={inputCls} /></label>
            <button disabled={!add.title.trim()} className={btn.primary}><Plus size={16} /> Add</button>
          </form>
          <div className="mb-4 flex flex-wrap gap-2">
            <button onClick={() => setBulk({ unit: '', text: '' })} className={btn.ghost}><ListPlus size={16} /> Add many topics</button>
            {topics?.length === 0 && others.length > 0 && (
              <div className="flex gap-2">
                <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} className={`${inputCls} sm:!w-56`} aria-label="Copy plan from">
                  <option value="">Copy plan from…</option>{others.map((p) => <option key={p.classId} value={`${p.classId}|${p.subjectId}`}>{p.classLabel} {p.subject}</option>)}
                </select>
                <button disabled={!copyFrom} onClick={copy} className={btn.ghost}><Copy size={16} /> Copy</button>
              </div>
            )}
          </div>

          {!topics ? <SpinnerGap size={22} className="animate-spin text-brand" /> : topics.length === 0 ? (
            <div className="card p-8 text-center text-sm muted">No topics planned for {pair.classLabel} {pair.subject} yet.</div>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr className="border-b border-line text-left text-xs uppercase muted dark:border-slate-800">
                  <th className="w-8 p-2" /><th className="p-2">Topic</th><th className="p-2">Planned</th>
                  {months.map((m) => <th key={m} className="w-12 p-1 text-center text-[10px]">{monthName(m)}</th>)}
                  <th className="p-2" />
                </tr></thead>
                <tbody className="divide-y divide-line dark:divide-slate-800">
                  {topics.map((t, i) => {
                    const newUnit = t.unit && t.unit !== topics[i - 1]?.unit;
                    return [
                      newUnit && <tr key={`u${t.id}`} className="bg-page dark:bg-slate-800"><td /><td colSpan={months.length + 3} className="p-2 text-xs font-black uppercase text-brand">{t.unit}</td></tr>,
                      <tr key={t.id}>
                        <td className="p-1">
                          <div className="flex flex-col">
                            <button disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-20" aria-label="Move up"><ArrowUp size={12} /></button>
                            <button disabled={i === topics.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-20" aria-label="Move down"><ArrowDown size={12} /></button>
                          </div>
                        </td>
                        <td className="p-2 font-semibold">{t.coveredOn && <CheckCircle size={14} weight="fill" className="mr-1 inline text-kpi-green" />}{t.title}</td>
                        <td className="whitespace-nowrap p-2 text-xs muted">{t.plannedFrom ? `${fmtDate(t.plannedFrom)}${t.plannedTo !== t.plannedFrom ? ` – ${fmtDate(t.plannedTo)}` : ''}` : 'No dates'}</td>
                        {months.map((m) => {
                          const on = t.plannedFrom && ym(t.plannedFrom) <= m && ym(t.plannedTo) >= m;
                          return <td key={m} className="p-1"><div className={`h-3 rounded ${on ? (t.coveredOn ? 'bg-kpi-green' : 'bg-brand') : ''}`} /></td>;
                        })}
                        <td className="whitespace-nowrap p-2 text-right">
                          <button onClick={() => setEditing(t)} className="rounded p-1 hover:bg-page dark:hover:bg-slate-800" aria-label={`Edit ${t.title}`}><PencilSimple size={14} /></button>
                          <button onClick={() => remove(t)} className="rounded p-1 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label={`Delete ${t.title}`}><Trash size={14} /></button>
                        </td>
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
              <p className="p-3 text-xs muted"><span className="mr-1 inline-block h-2 w-4 rounded bg-brand" /> planned <span className="ml-3 mr-1 inline-block h-2 w-4 rounded bg-kpi-green" /> taught (marked in Syllabus Progress)</p>
            </div>
          )}
        </>
      )}
      {bulk && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Add many topics">
          <div className="card w-full max-w-lg space-y-3 p-5">
            <div className="flex items-center justify-between"><h3 className="font-black">Add many topics</h3><button onClick={() => setBulk(null)} aria-label="Close"><X size={18} /></button></div>
            <p className="text-xs muted">One topic per line. To set the unit on a line, write <b>Unit name: topic</b>. Lines without a unit use the unit below.</p>
            <input value={bulk.unit} onChange={(e) => setBulk({ ...bulk, unit: e.target.value })} placeholder="Unit for lines without one (optional)" className={inputCls} />
            <textarea rows={10} value={bulk.text} onChange={(e) => setBulk({ ...bulk, text: e.target.value })} placeholder={'Unit 1 Numbers: Place value\nUnit 1 Numbers: Comparing numbers\nUnit 2 Fractions: Halves and quarters'} className={`${inputCls} resize-y font-mono text-xs`} />
            <button disabled={!bulk.text.trim()} onClick={addBulk} className={`${btn.primary} w-full justify-center`}>Add {bulk.text.split('\n').filter((l) => l.trim()).length} topics</button>
          </div>
        </div>
      )}
      {editing && <TopicForm initial={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}
