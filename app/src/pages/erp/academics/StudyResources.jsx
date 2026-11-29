import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, SpinnerGap, X, Trash, FilePdf, FileImage, YoutubeLogo, GoogleDriveLogo, LinkSimple, UploadSimple } from '@phosphor-icons/react';
import { call } from '../../../lib/api';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const api = {
  options: () => call('GET', '/api/resources/options'),
  list: (f) => call('GET', `/api/resources?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`),
  add: (d) => call('POST', '/api/resources', d),
  remove: (id) => call('DELETE', `/api/resources/${id}`),
};
const MAX = 2 * 1024 * 1024;
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const readAsDataUrl = (file) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(file); });

export function ResourceIcon({ x, size: s = 26 }) {
  if (x.kind === 'file') return x.type === 'pdf' ? <FilePdf size={s} className="shrink-0 text-kpi-red" /> : <FileImage size={s} className="shrink-0 text-brand" />;
  if (x.linkType === 'youtube') return <YoutubeLogo size={s} weight="fill" className="shrink-0 text-[#FF0000]" />;
  if (x.linkType === 'drive') return <GoogleDriveLogo size={s} className="shrink-0 text-kpi-green" />;
  return <LinkSimple size={s} className="shrink-0 text-brand" />;
}

function AddForm({ options, initial, onClose, onSaved }) {
  const [f, setF] = useState({ ...initial, kind: 'file', title: '', description: '', url: '', topicId: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const classes = [...new Map(options.map((o) => [o.classId, o.classLabel])).entries()];
  const subjects = options.filter((o) => o.classId === Number(f.classId));
  const topics = subjects.find((o) => o.subjectId === Number(f.subjectId))?.topics || [];
  function pick(e) {
    const x = e.target.files?.[0]; e.target.value = '';
    if (!x) return;
    if (x.size > MAX) return setError(`${x.name} is ${size(x.size)}. Files must be 2 MB or smaller.`);
    if (!/^(application\/pdf|image\/(png|jpeg))$/.test(x.type)) return setError('Only PDF, JPG and PNG files. For other files (Word, PowerPoint, videos) share a Google Drive or YouTube link.');
    setError(''); setFile(x);
    if (!f.title) setF((y) => ({ ...y, title: x.name.replace(/\.[^.]+$/, '') }));
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const body = { classId: Number(f.classId), subjectId: Number(f.subjectId), topicId: f.topicId || null, title: f.title, description: f.description, kind: f.kind,
      ...(f.kind === 'link' ? { url: f.url } : { fileName: file?.name, file: file ? await readAsDataUrl(file) : null }) };
    const r = await api.add(body);
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onSaved();
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Share a resource">
      <form onSubmit={save} className="card w-full max-w-lg space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">Share a resource</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="grid grid-cols-2 gap-2">
          <select value={f.classId} onChange={(e) => setF({ ...f, classId: e.target.value, subjectId: '', topicId: '' })} className={inputCls} aria-label="Class">
            <option value="">Class</option>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
          <select value={f.subjectId} disabled={!f.classId} onChange={(e) => setF({ ...f, subjectId: e.target.value, topicId: '' })} className={inputCls} aria-label="Subject">
            <option value="">Subject</option>{subjects.map((o) => <option key={o.subjectId} value={o.subjectId}>{o.subject}</option>)}</select>
        </div>
        {topics.length > 0 && (
          <select value={f.topicId} onChange={(e) => setF({ ...f, topicId: e.target.value })} className={inputCls} aria-label="Syllabus topic">
            <option value="">Syllabus topic (optional)</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
        )}
        <div className="flex rounded-lg bg-page p-1 dark:bg-slate-800">
          {[['file', 'Upload a file'], ['link', 'Share a link']].map(([k, v]) => (
            <button type="button" key={k} onClick={() => setF({ ...f, kind: k })} className={`flex-1 rounded-md py-1.5 text-sm font-bold ${f.kind === k ? 'bg-white text-brand shadow-card dark:bg-slate-900' : 'muted'}`}>{v}</button>
          ))}
        </div>
        {f.kind === 'file' ? (
          <div className="flex items-center gap-2">
            <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" onChange={pick} className="hidden" />
            <button type="button" onClick={() => input.current?.click()} className={btn.ghost}><UploadSimple size={16} /> Choose file</button>
            <span className="truncate text-sm muted">{file ? `${file.name} (${size(file.size)})` : 'PDF, JPG or PNG, up to 2 MB'}</span>
          </div>
        ) : (
          <input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://www.youtube.com/watch?v=… or a Google Drive link" className={inputCls} />
        )}
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Title, e.g. Fractions worksheet" className={inputCls} />
        <textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Note for students (optional)" className={`${inputCls} resize-y`} />
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button disabled={busy || !f.classId || !f.subjectId || !f.title.trim() || (f.kind === 'file' ? !file : !f.url.trim())} className={`${btn.primary} w-full justify-center`}>
          {busy ? <SpinnerGap size={16} className="animate-spin" /> : <Plus size={16} />} Share with class</button>
      </form>
    </div>
  );
}

/** Academics → Study Resources: files and links shared with a class & subject; students see them in the app (Tools → Resources). */
export default function StudyResources() {
  const [options, setOptions] = useState(null);
  const [filter, setFilter] = useState({ classId: '', subjectId: '' });
  const [list, setList] = useState(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { api.options().then((r) => setOptions(r.ok ? r.data : [])); }, []);
  const load = useCallback(() => api.list(filter).then((r) => setList(r.ok ? r.data : [])), [filter]);
  useEffect(() => { load(); }, [load]);
  async function remove(x) {
    if (!window.confirm(`Delete "${x.title}"? Students will no longer see it.`)) return;
    const r = await api.remove(x.id);
    if (r.ok) load(); else setMsg({ ok: false, text: r.data.error });
  }
  if (!options) return <SpinnerGap size={24} className="animate-spin text-brand" />;
  const classes = [...new Map(options.map((o) => [o.classId, o.classLabel])).entries()];
  const subjects = [...new Map(options.filter((o) => !filter.classId || o.classId === Number(filter.classId)).map((o) => [o.subjectId, o.subject])).entries()];
  return (
    <div>
      <PageHead group="Academics" title="Study Resources">
        <button disabled={!options.length} onClick={() => setAdding(true)} className={btn.primary}><Plus size={16} /> Share a resource</button>
      </PageHead>
      {!options.length && <p className="mb-3 rounded-lg bg-page p-3 text-sm muted dark:bg-slate-800">You have no classes yet. Resources can be shared with the classes and subjects you teach (set in Academic Mapping).</p>}
      <div className="card mb-4 flex flex-wrap gap-2 p-3">
        <select value={filter.classId} onChange={(e) => setFilter({ classId: e.target.value, subjectId: '' })} className={`${inputCls} sm:!w-44`} aria-label="Filter by class">
          <option value="">All classes</option>{classes.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
        <select value={filter.subjectId} onChange={(e) => setFilter({ ...filter, subjectId: e.target.value })} className={`${inputCls} sm:!w-44`} aria-label="Filter by subject">
          <option value="">All subjects</option>{subjects.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>
      </div>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {!list ? <SpinnerGap size={22} className="animate-spin text-brand" /> : list.length === 0 ? (
        <div className="card p-8 text-center text-sm muted">Nothing shared yet. Upload worksheets and notes (PDF/images) or share YouTube and Google Drive links; students open them in the app.</div>
      ) : (
        <ul className="card divide-y divide-line dark:divide-slate-800">
          {list.map((x) => (
            <li key={x.id} className="flex items-center gap-3 p-3">
              <ResourceIcon x={x} />
              <div className="min-w-0 flex-1">
                <a href={x.kind === 'link' ? x.url : `/api/resources/${x.id}/file`} target="_blank" rel="noopener noreferrer" className="font-bold hover:text-brand">{x.title}</a>
                <p className="truncate text-xs muted">{x.classLabel} · {x.subject}{x.topic ? ` · ${x.topic}` : ''} · {fmtDate(x.createdAt.slice(0, 10))}{x.by ? ` · ${x.by}` : ''}{x.size ? ` · ${size(x.size)}` : ''}</p>
                {x.description && <p className="text-sm muted">{x.description}</p>}
              </div>
              {x.canDelete && <button onClick={() => remove(x)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label={`Delete ${x.title}`}><Trash size={16} /></button>}
            </li>
          ))}
        </ul>
      )}
      {adding && <AddForm options={options} initial={{ classId: filter.classId, subjectId: filter.subjectId }} onClose={() => setAdding(false)}
        onSaved={() => { setAdding(false); load(); setMsg({ ok: true, text: 'Shared. Students of that class can open it in the app (Tools → Resources).' }); }} />}
    </div>
  );
}
