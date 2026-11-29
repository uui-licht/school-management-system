import { useEffect, useState } from 'react';
import { Plus, Trash, PencilSimple, Check, X, SpinnerGap, BookOpen } from '@phosphor-icons/react';
import { classesApi } from '../../../lib/classesApi';
import { PageHead, btn, inputCls } from '../students/common';

// Common subjects in Pakistani schools, offered as one-click additions.
const COMMON = ['English', 'Urdu', 'Mathematics', 'General Science', 'Islamiat', 'Social Studies', 'Computer', 'Pakistan Studies',
  'Physics', 'Chemistry', 'Biology', 'Nazra Quran', 'Drawing', 'Sindhi'];

export default function Subjects() {
  const [rows, setRows] = useState(null);
  const [f, setF] = useState({ name: '', code: '' });
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');

  const load = () => classesApi.subjects().then((r) => setRows(r.ok ? r.data : []));
  useEffect(() => { load(); }, []);

  async function add(e, name = f.name, code = f.code) {
    e?.preventDefault();
    setError('');
    const r = await classesApi.addSubject({ name, code });
    if (!r.ok) return setError(r.data.error);
    setF({ name: '', code: '' });
    load();
  }
  async function save() {
    const r = await classesApi.updateSubject(edit.id, { name: edit.name, code: edit.code });
    if (!r.ok) return setError(r.data.error);
    setEdit(null); setError(''); load();
  }
  async function remove(s) {
    if (!confirm(`Delete ${s.name}?`)) return;
    const r = await classesApi.removeSubject(s.id);
    if (!r.ok) return setError(r.data.error);
    setError(''); load();
  }

  const existing = new Set((rows || []).map((s) => s.name.toLowerCase()));
  const suggestions = COMMON.filter((n) => !existing.has(n.toLowerCase()));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHead group="Academics" title="Subjects" />
      <form onSubmit={add} className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-[200px] flex-1"><span className="mb-1 block text-xs font-bold uppercase">Subject name</span>
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Mathematics" className={inputCls} /></label>
        <label className="w-32"><span className="mb-1 block text-xs font-bold uppercase">Code</span>
          <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="MATH" className={inputCls} /></label>
        <button disabled={!f.name.trim()} className={btn.primary}><Plus size={16} weight="bold" /> Add</button>
        {suggestions.length > 0 && (
          <div className="w-full">
            <p className="mb-1 text-xs muted">Quick add:</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((n) => (
                <button key={n} type="button" onClick={() => add(null, n, '')} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold hover:bg-brand hover:text-white dark:bg-slate-800">+ {n}</button>
              ))}
            </div>
          </div>
        )}
      </form>
      {error && <p className="mb-3 text-sm font-semibold text-kpi-red">{error}</p>}

      {!rows ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-10 text-center"><BookOpen size={36} className="text-brand" /><p className="font-bold">No subjects yet</p></div>
      ) : (
        <div className="card divide-y divide-line dark:divide-slate-800">
          {rows.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              {edit?.id === s.id ? (
                <>
                  <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className={`${inputCls} flex-1`} aria-label="Subject name" />
                  <input value={edit.code || ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} className={`${inputCls} !w-28`} aria-label="Code" />
                  <button onClick={save} className={`${btn.primary} px-2`} aria-label="Save"><Check size={16} /></button>
                  <button onClick={() => setEdit(null)} className={`${btn.ghost} px-2`} aria-label="Cancel"><X size={16} /></button>
                </>
              ) : (
                <>
                  <p className="flex-1 font-semibold">{s.name} {s.code && <span className="ml-1 font-mono text-xs muted">{s.code}</span>}</p>
                  <span className="text-xs muted">{s.classes} class{s.classes === 1 ? '' : 'es'}</span>
                  <button onClick={() => setEdit(s)} className={`${btn.ghost} px-2`} aria-label={`Edit ${s.name}`}><PencilSimple size={16} /></button>
                  <button onClick={() => remove(s)} className={`${btn.ghost} px-2`} aria-label={`Delete ${s.name}`}><Trash size={16} /></button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
