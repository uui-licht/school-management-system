import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Key, SpinnerGap, ArrowsClockwise, Prohibit, CheckCircle, Printer, X } from '@phosphor-icons/react';
import { accessApi, getSession } from '../../../lib/api';
import { CLASSES, SECTIONS, classLabel } from '../../../data/classes';
import { PageHead, btn, inputCls } from './common';

/** Login slips with one-time passwords (printable, 2 columns). */
export function CredentialSlips({ items, schoolId, kind, onClose }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Login slips">
      <div className="mx-auto max-w-3xl">
        <div className="card mb-3 flex flex-wrap items-center justify-between gap-2 p-4">
          <p className="text-sm"><b>{items.length} login(s) ready.</b> Print or note these now; passwords are shown only once.</p>
          <div className="flex gap-2">
            <button onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print slips</button>
            <button onClick={onClose} className={btn.ghost}><X size={16} /> Close</button>
          </div>
        </div>
        <div className="print-area grid grid-cols-1 gap-3 bg-white p-3 sm:grid-cols-2">
          {items.map((x) => (
            <div key={x.loginId} className="avoid-break rounded-lg border-2 border-dashed border-slate-300 p-4 text-sm text-slate-900">
              <p className="font-black">{x.name}</p>
              {x.detail && <p className="text-xs text-slate-500">{x.detail}</p>}
              <p className="mt-2 text-xs uppercase text-slate-500">{kind} app sign-in</p>
              <dl className="mt-1 grid grid-cols-[90px_1fr] gap-y-0.5 font-mono">
                <dt className="text-slate-500">School ID</dt><dd>{schoolId}</dd>
                <dt className="text-slate-500">Sign-in ID</dt><dd>{x.loginId}</dd>
                <dt className="text-slate-500">Password</dt><dd className="font-bold">{x.password}</dd>
              </dl>
              <p className="mt-2 text-[11px] text-slate-500">Please change the password after the first sign-in.</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Students → App Logins (principal). Sign-in ID is the admission number. */
export default function StudentLogins() {
  const schoolId = getSession()?.schoolId;
  const [f, setF] = useState({ className: '', section: '' });
  const [rows, setRows] = useState(null);
  const [sel, setSel] = useState(new Set());
  const [slips, setSlips] = useState(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(() => { setRows(null); accessApi.students(f).then((r) => { setRows(r.ok ? r.data : []); setSel(new Set()); }); }, [f]);
  useEffect(() => { load(); }, [load]);

  const without = (rows || []).filter((r) => !r.login);
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function create(ids) {
    setMsg('');
    const r = await accessApi.createStudents(ids);
    if (!r.ok) return setMsg(r.data.error);
    if (!r.data.created.length) return setMsg('Nothing created (they may already have logins).');
    setSlips(r.data.created.map((x) => ({ name: x.name, detail: `${classLabel(x)} · ${x.admissionNo}`, loginId: x.loginId, password: x.password })));
    load();
  }
  async function reset(row) {
    const r = await accessApi.resetPortal(row.login.id);
    if (!r.ok) return setMsg(r.data.error);
    setSlips([{ name: row.name, detail: `${classLabel(row)} · ${row.admissionNo}`, loginId: r.data.loginId, password: r.data.password }]);
  }
  async function toggleActive(row) {
    const r = await accessApi.update(row.login.id, { active: !row.login.active });
    setMsg(r.ok ? `${row.name}'s login ${r.data.active ? 'enabled' : 'disabled'}.` : r.data.error);
    load();
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead title="Student App Logins">
        <Link to="/erp/parents_directory" className={btn.ghost}><Key size={16} /> Parent logins</Link>
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">Students sign in to the app at the school login with your School ID, their <b>admission number</b> and password. They only see their own fees, attendance, timetable and published results.</p>

      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <select value={f.className} onChange={(e) => setF({ ...f, className: e.target.value })} className={`${inputCls} sm:!w-44`} aria-label="Class">
          <option value="">All classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={`${inputCls} sm:!w-36`} aria-label="Section">
          <option value="">All sections</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="ml-auto text-sm muted">{rows ? `${rows.length - without.length} of ${rows.length} have logins` : ''}</span>
        <button disabled={!sel.size} onClick={() => create([...sel])} className={btn.ghost}><Key size={16} /> Create for selected ({sel.size})</button>
        <button disabled={!without.length} onClick={() => create(without.map((r) => r.studentId))} className={btn.primary}><Key size={16} /> Create for all without ({without.length})</button>
      </div>
      {msg && <p className="mb-3 text-sm font-semibold text-brand">{msg}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide muted">
              <th className="px-4 py-3" />{['Student', 'Class', 'Sign-in ID', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {!rows && <tr><td colSpan={6} className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></td></tr>}
            {rows?.length === 0 && <tr><td colSpan={6} className="p-10 text-center muted">No active students.</td></tr>}
            {rows?.map((row) => (
              <tr key={row.studentId} className="border-t border-line dark:border-slate-800">
                <td className="px-4 py-2.5">{!row.login && <input type="checkbox" checked={sel.has(row.studentId)} onChange={() => toggle(row.studentId)} aria-label={`Select ${row.name}`} />}</td>
                <td className="px-4 py-2.5"><Link to={`/erp/students/${row.studentId}`} className="font-bold hover:text-brand">{row.name}</Link></td>
                <td className="px-4 py-2.5">{classLabel(row)}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{row.login ? row.admissionNo : <span className="font-sans muted">No login</span>}</td>
                <td className="px-4 py-2.5">{!row.login ? '—' : row.login.active
                  ? <span className="text-xs font-bold uppercase text-kpi-green">Active</span> : <span className="text-xs font-bold uppercase text-kpi-red">Disabled</span>}</td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-1">
                    {!row.login ? (
                      <button onClick={() => create([row.studentId])} className={`${btn.primary} px-3 py-1.5 text-xs`}><Key size={14} /> Create</button>
                    ) : (
                      <>
                        <button onClick={() => reset(row)} className={`${btn.ghost} px-3 py-1.5 text-xs`}><ArrowsClockwise size={14} /> Reset</button>
                        <button onClick={() => toggleActive(row)} className={`${row.login.active ? btn.danger : btn.ghost} px-3 py-1.5 text-xs`}>
                          {row.login.active ? <><Prohibit size={14} /> Disable</> : <><CheckCircle size={14} /> Enable</>}
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {slips && <CredentialSlips items={slips} schoolId={schoolId} kind="Student" onClose={() => setSlips(null)} />}
    </div>
  );
}
