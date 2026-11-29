import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, SpinnerGap, PencilSimple, Trash, ArrowUp, ArrowDown, X, Eye, EyeSlash, FloppyDisk } from '@phosphor-icons/react';
import { call } from '../../../lib/api';
import { PageHead, btn, inputCls } from './common';

export const formBuilderApi = {
  get: () => call('GET', '/api/form-builder'),
  add: (d) => call('POST', '/api/form-builder/fields', d),
  update: (id, d) => call('PUT', `/api/form-builder/fields/${id}`, d),
  remove: (id) => call('DELETE', `/api/form-builder/fields/${id}`),
  order: (ids) => call('PUT', '/api/form-builder/order', { ids }),
  hidden: (hidden) => call('PUT', '/api/form-builder/hidden', { hidden }),
};
export const FIELD_TYPES = { text: 'Short text', textarea: 'Long text', number: 'Number', date: 'Date', select: 'Dropdown', yesno: 'Yes / No' };
const ALWAYS = ['Admission No', 'Admission Date', 'Class', 'Section', 'Status', 'Full Name', 'Father / Guardian Name', 'Gender', 'Date of Birth', 'Guardian Phone', 'Photo'];

function FieldForm({ initial, filled, onClose, onSaved }) {
  const [f, setF] = useState({ ...initial, optionsText: (initial.options || []).join('\n') });
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    const body = { label: f.label, type: f.type, required: f.required, help: f.help, options: f.optionsText.split('\n') };
    const r = f.id ? await formBuilderApi.update(f.id, body) : await formBuilderApi.add(body);
    if (!r.ok) return setError(r.data.error);
    onSaved(r.data);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Field">
      <form onSubmit={save} className="card w-full max-w-md space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit field' : 'Add field'}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Field name</span>
          <input autoFocus value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="e.g. Religion, Transport route, Allergies" className={inputCls} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Type</span>
          <select value={f.type} disabled={!!filled} onChange={(e) => setF({ ...f, type: e.target.value })} className={inputCls}>
            {Object.entries(FIELD_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {!!filled && <span className="mt-1 block text-xs muted">{filled} student(s) have an answer, so the type is locked.</span>}</label>
        {f.type === 'select' && (
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Options (one per line)</span>
            <textarea rows={4} value={f.optionsText} onChange={(e) => setF({ ...f, optionsText: e.target.value })} placeholder={'Route 1\nRoute 2\nOwn transport'} className={`${inputCls} resize-y`} /></label>
        )}
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Hint (optional)</span>
          <input value={f.help || ''} onChange={(e) => setF({ ...f, help: e.target.value })} placeholder="Shown under the field" className={inputCls} /></label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.required} onChange={(e) => setF({ ...f, required: e.target.checked })} /> Required on the admission form</label>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button disabled={!f.label.trim()} className={`${btn.primary} w-full justify-center`}><FloppyDisk size={16} /> Save field</button>
      </form>
    </div>
  );
}

/** Students → Form Builder: the school's own extra admission-form fields, and hiding unused optional fields. */
export default function FormBuilder() {
  const [d, setD] = useState(null);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = () => formBuilderApi.get().then((r) => (r.ok ? setD(r.data) : setMsg({ ok: false, text: r.data.error })));
  useEffect(() => { load(); }, []);
  if (!d) return <SpinnerGap size={24} className="animate-spin text-brand" />;
  const can = d.canEdit;

  async function move(i, dir) {
    const ids = d.fields.map((f) => f.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    const r = await formBuilderApi.order(ids);
    if (r.ok) load(); else setMsg({ ok: false, text: r.data.error });
  }
  async function remove(f) {
    const warn = f.filled ? ` ${f.filled} student(s) have an answer in it; those answers will be deleted too.` : '';
    if (!window.confirm(`Delete the field "${f.label}"?${warn} This cannot be undone.`)) return;
    const r = await formBuilderApi.remove(f.id);
    if (r.ok) { load(); setMsg({ ok: true, text: `Deleted "${f.label}".` }); } else setMsg({ ok: false, text: r.data.error });
  }
  async function toggleHidden(k) {
    const hidden = d.hidden.includes(k) ? d.hidden.filter((x) => x !== k) : [...d.hidden, k];
    const r = await formBuilderApi.hidden(hidden);
    if (r.ok) setD({ ...d, hidden: r.data.hidden }); else setMsg({ ok: false, text: r.data.error });
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead title="Form Builder">
        <Link to="/erp/students_admissions" className={btn.ghost}><Eye size={16} /> See the admission form</Link>
        {can && <button onClick={() => setEditing({ label: '', type: 'text', required: false, help: '', options: [] })} className={btn.primary}><Plus size={16} /> Add field</button>}
      </PageHead>
      {!can && <p className="mb-3 rounded-lg bg-page p-3 text-sm muted dark:bg-slate-800">Only the principal can change the admission form. You can see the current setup.</p>}
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="card p-4">
          <h2 className="mb-1 text-sm font-black uppercase tracking-wide text-brand">Your extra fields</h2>
          <p className="mb-3 text-xs muted">Shown in an "Additional information" section of New Admission and Edit Student, and on the student profile.</p>
          {d.fields.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm muted dark:border-slate-700">No extra fields yet. Add things your school records, e.g. Religion, Mother tongue, Transport route, Allergies, Sibling in school.</p>
          ) : (
            <ul className="divide-y divide-line dark:divide-slate-800">
              {d.fields.map((f, i) => (
                <li key={f.id} className="flex items-center gap-3 py-2.5">
                  {can && (
                    <div className="flex flex-col">
                      <button disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-0.5 disabled:opacity-20" aria-label={`Move ${f.label} up`}><ArrowUp size={14} /></button>
                      <button disabled={i === d.fields.length - 1} onClick={() => move(i, 1)} className="rounded p-0.5 disabled:opacity-20" aria-label={`Move ${f.label} down`}><ArrowDown size={14} /></button>
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{f.label}{f.required && <span className="text-kpi-red"> *</span>}</p>
                    <p className="truncate text-xs muted">{FIELD_TYPES[f.type]}{f.type === 'select' ? `: ${f.options.join(', ')}` : ''}{f.help ? ` · "${f.help}"` : ''} · {f.filled} answer{f.filled === 1 ? '' : 's'}</p>
                  </div>
                  {can && <>
                    <button onClick={() => setEditing(f)} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label={`Edit ${f.label}`}><PencilSimple size={16} /></button>
                    <button onClick={() => remove(f)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label={`Delete ${f.label}`}><Trash size={16} /></button>
                  </>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card h-fit p-4">
          <h2 className="mb-1 text-sm font-black uppercase tracking-wide text-brand">Standard fields</h2>
          <p className="mb-3 text-xs muted">Optional fields your school doesn't use can be hidden. Hidden fields keep any data already saved.</p>
          <ul className="space-y-1.5">
            {Object.entries(d.hideable).map(([k, label]) => {
              const hidden = d.hidden.includes(k);
              return (
                <li key={k} className="flex items-center justify-between gap-2 text-sm">
                  <span className={hidden ? 'muted line-through' : 'font-semibold'}>{label}</span>
                  <button disabled={!can} onClick={() => toggleHidden(k)} className={`${btn.ghost} px-2 py-1 text-xs`} aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}>
                    {hidden ? <><EyeSlash size={14} /> Hidden</> : <><Eye size={14} /> Shown</>}</button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs muted">Always on the form: {ALWAYS.join(', ')}.</p>
        </section>
      </div>
      {editing && <FieldForm initial={editing} filled={editing.filled} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); setMsg({ ok: true, text: 'Saved. The admission form is updated.' }); }} />}
    </div>
  );
}
