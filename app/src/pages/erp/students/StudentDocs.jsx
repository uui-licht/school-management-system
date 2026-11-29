import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadSimple, FilePdf, FileImage, Trash, SpinnerGap, DownloadSimple, Eye, Warning } from '@phosphor-icons/react';
import { call } from '../../../lib/api';
import { btn, inputCls, fmtDate } from './common';

export const DOC_CATEGORIES = {
  bform: 'B-Form / Birth registration', birth: 'Birth certificate', slc: 'Previous school leaving certificate',
  result: 'Previous result card', guardian_cnic: "Guardian's CNIC", medical: 'Medical / vaccination record',
  photo: 'Photograph', other: 'Other',
};
export const STAFF_DOC_CATEGORIES = {
  cnic: 'CNIC', cv: 'CV / resume', education: 'Degree / educational certificate', experience: 'Experience letter',
  contract: 'Appointment letter / contract', police: 'Police character certificate', medical: 'Medical certificate',
  photo: 'Photograph', other: 'Other',
};
const qs = (f) => new URLSearchParams(Object.entries(f).filter(([, v]) => v));
export const docsApi = {
  students: (f = {}) => call('GET', `/api/documents/students?${qs(f)}`),
  list: (sid) => call('GET', `/api/documents/student/${sid}`),
  upload: (sid, d) => call('POST', `/api/documents/student/${sid}`, d),
  remove: (id) => call('DELETE', `/api/documents/${id}`),
};
export const staffDocsApi = {
  staff: (f = {}) => call('GET', `/api/staff-documents/staff?${qs(f)}`),
  list: (id) => call('GET', `/api/staff-documents/staff/${id}`),
  upload: (id, d) => call('POST', `/api/staff-documents/staff/${id}`, d),
  remove: (id) => call('DELETE', `/api/staff-documents/${id}`),
};
const KINDS = {
  student: { api: docsApi, categories: DOC_CATEGORIES, base: '/api/documents', first: 'bform', who: 'Students', expiry: false },
  staff: { api: staffDocsApi, categories: STAFF_DOC_CATEGORIES, base: '/api/staff-documents', first: 'cnic', who: 'HR & Payroll', expiry: true },
};
const MAX = 2 * 1024 * 1024;
const size = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const readAsDataUrl = (file) => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(file); });

/** Documents of one student or staff member: upload, view, download, delete. */
export function DocsPanel({ kind, ownerId, onChange }) {
  const k = KINDS[kind];
  const [docs, setDocs] = useState(null);
  const [category, setCategory] = useState(k.first);
  const [title, setTitle] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const input = useRef(null);
  const load = useCallback(() => k.api.list(ownerId).then((r) => (r.ok ? setDocs(r.data) : setMsg({ ok: false, text: r.data.error }))), [k, ownerId]);
  useEffect(() => { setDocs(null); setMsg(null); load(); }, [load]);

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX) return setMsg({ ok: false, text: `${file.name} is ${size(file.size)}. Files must be 2 MB or smaller.` });
    if (!/^(application\/pdf|image\/(png|jpeg))$/.test(file.type)) return setMsg({ ok: false, text: 'Only PDF, JPG and PNG files are allowed.' });
    setBusy(true); setMsg(null);
    const r = await k.api.upload(ownerId, { category, title, expiresOn: expiresOn || null, fileName: file.name, file: await readAsDataUrl(file) });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setTitle(''); setExpiresOn('');
    setMsg({ ok: true, text: `Uploaded ${file.name}.` });
    load(); onChange?.();
  }
  async function remove(d) {
    if (!window.confirm(`Delete "${d.title || k.categories[d.category]}" (${d.fileName})? This cannot be undone.`)) return;
    const r = await k.api.remove(d.id);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    load(); onChange?.();
  }

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 rounded-lg bg-page p-3 sm:flex-row sm:flex-wrap sm:items-end dark:bg-slate-800">
        <label className="block sm:w-56"><span className="mb-1 block text-xs font-bold uppercase">Document</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            {Object.entries(k.categories).map(([key, v]) => <option key={key} value={key}>{v}</option>)}
          </select></label>
        <label className="block flex-1"><span className="mb-1 block text-xs font-bold uppercase">Note (optional)</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. front side, MA English" className={inputCls} /></label>
        {k.expiry && <label className="block sm:w-40"><span className="mb-1 block text-xs font-bold uppercase">Expires (optional)</span>
          <input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} className={inputCls} /></label>}
        <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" onChange={upload} className="hidden" />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={btn.primary}>
          {busy ? <SpinnerGap size={16} className="animate-spin" /> : <UploadSimple size={16} />} Upload file</button>
      </div>
      <p className="mb-2 text-xs muted">PDF, JPG or PNG, up to 2 MB each. Files are private: only staff with access to {k.who} can open them.</p>
      {msg && <p className={`mb-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {!docs ? <SpinnerGap size={20} className="animate-spin text-brand" /> : docs.length === 0 ? <p className="py-4 text-sm muted">No documents uploaded yet.</p> : (
        <ul className="divide-y divide-line dark:divide-slate-800">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              {d.type === 'pdf' ? <FilePdf size={28} className="shrink-0 text-kpi-red" /> : <FileImage size={28} className="shrink-0 text-brand" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{k.categories[d.category] || d.category}{d.title ? ` — ${d.title}` : ''}</p>
                <p className="truncate text-xs muted">{d.fileName} · {size(d.size)} · {fmtDate(d.createdAt.slice(0, 10))}{d.uploadedBy ? ` · ${d.uploadedBy}` : ''}</p>
                {d.expiresOn && <p className={`flex items-center gap-1 text-xs font-bold ${d.expired ? 'text-kpi-red' : 'muted'}`}>{d.expired && <Warning size={12} />}{d.expired ? 'Expired' : 'Expires'} {fmtDate(d.expiresOn)}</p>}
              </div>
              <a href={`${k.base}/${d.id}/file`} target="_blank" rel="noopener" className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label={`View ${d.fileName}`}><Eye size={16} /></a>
              <a href={`${k.base}/${d.id}/file?download=1`} className="rounded p-1.5 hover:bg-page dark:hover:bg-slate-800" aria-label={`Download ${d.fileName}`}><DownloadSimple size={16} /></a>
              {d.canDelete && <button onClick={() => remove(d)} className="rounded p-1.5 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label={`Delete ${d.fileName}`}><Trash size={16} /></button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function StudentDocs({ studentId, onChange }) {
  return <DocsPanel kind="student" ownerId={studentId} onChange={onChange} />;
}
