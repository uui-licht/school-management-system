import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SpinnerGap, MagnifyingGlass, FolderOpen } from '@phosphor-icons/react';
import { DocsPanel, STAFF_DOC_CATEGORIES, staffDocsApi } from '../students/StudentDocs';
import { PageHead, inputCls } from '../students/common';
import { StaffAvatar } from './StaffRegister';

/** HR & Payroll → Staff Documents: CNIC, CV, degrees, contracts… per staff member. */
export default function StaffDocuments() {
  const [f, setF] = useState({ type: '', q: '', missing: '', expired: '', status: 'active' });
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(null);
  const load = useCallback(() => staffDocsApi.staff(f).then((r) => setList(r.ok ? r.data : [])), [f]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const current = list?.find((s) => s.id === sel);

  return (
    <div>
      <PageHead group="HR & Payroll" title="Staff Documents" />
      <div className="card mb-4 flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap">
        <select value={f.type} onChange={set('type')} className={`${inputCls} sm:!w-40`} aria-label="Type"><option value="">All staff</option><option value="teacher">Teachers</option><option value="other">Other staff</option></select>
        <select value={f.missing} onChange={set('missing')} className={`${inputCls} sm:!w-64`} aria-label="Missing document">
          <option value="">Any documents</option>{Object.entries(STAFF_DOC_CATEGORIES).map(([k, v]) => <option key={k} value={k}>Missing: {v}</option>)}
        </select>
        <select value={f.expired} onChange={set('expired')} className={`${inputCls} sm:!w-48`} aria-label="Expired"><option value="">Expired or not</option><option value="1">Has expired documents</option></select>
        <select value={f.status} onChange={set('status')} className={`${inputCls} sm:!w-32`} aria-label="Status"><option value="active">Active</option><option value="left">Left</option></select>
        <label className="relative flex-1"><MagnifyingGlass size={16} className="absolute left-3 top-2.5 muted" />
          <input value={f.q} onChange={set('q')} placeholder="Search name, staff no, designation" className={`${inputCls} pl-9`} /></label>
      </div>
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className="card max-h-[70vh] overflow-y-auto">
          {!list ? <SpinnerGap size={22} className="m-4 animate-spin text-brand" /> : list.length === 0 ? <p className="p-4 text-sm muted">No staff match.</p> : list.map((s) => (
            <button key={s.id} onClick={() => setSel(s.id)} className={`flex w-full items-center gap-3 border-b border-line p-3 text-left hover:bg-page dark:border-slate-800 dark:hover:bg-slate-800 ${sel === s.id ? 'bg-brand/5' : ''}`}>
              <StaffAvatar s={s} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{s.name}</p>
                <p className="truncate text-xs muted">{s.designation} · {s.staffNo}</p>
              </div>
              {s.expired > 0 && <span className="shrink-0 rounded-full bg-kpi-red/15 px-2 py-0.5 text-[10px] font-bold text-kpi-red">{s.expired} expired</span>}
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${s.docs ? 'bg-brand/10 text-brand' : 'bg-kpi-amber/15 text-kpi-amber'}`}>{s.docs || 'No'} doc{s.docs === 1 ? '' : 's'}</span>
            </button>
          ))}
        </div>
        <div className="card p-4">
          {!current ? (
            <div className="grid h-full min-h-[200px] place-items-center text-center text-sm muted"><div><FolderOpen size={36} className="mx-auto mb-2" />Select a staff member to see or upload documents.</div></div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-black">{current.name}</p><p className="text-xs muted">{current.designation} · {current.staffNo}</p></div>
                <Link to={`/erp/staff/${current.id}`} className="text-sm font-bold text-brand">Open profile</Link>
              </div>
              <DocsPanel key={current.id} kind="staff" ownerId={current.id} onChange={load} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
