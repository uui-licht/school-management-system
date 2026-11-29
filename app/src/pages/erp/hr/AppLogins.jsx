import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Key, SpinnerGap, X, ArrowsClockwise, Prohibit, CheckCircle, ShieldCheck, Copy } from '@phosphor-icons/react';
import { accessApi } from '../../../lib/api';
import { PageHead, btn, inputCls } from '../students/common';
import { StaffAvatar } from './StaffRegister';

// Server stores UTC ("YYYY-MM-DD HH:MM:SS"); show it in local time.
const lastSeen = (utc) => new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Random, readable temporary password (no ambiguous characters).
function makePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(10);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join('');
}

/** type: 'teacher' (Teacher App Logins) or undefined (Staff App Logins: everyone). */
export default function AppLogins({ type }) {
  const [rows, setRows] = useState(null);
  const [perms, setPerms] = useState([]);
  const [modal, setModal] = useState(null);   // {mode:'create'|'reset', row, email, password, permissions, error}
  const [shown, setShown] = useState(null);   // {name, email, password} to hand over once
  const [msg, setMsg] = useState('');

  const load = useCallback(() => { accessApi.users(type).then((r) => setRows(r.ok ? r.data : [])); }, [type]);
  useEffect(() => { load(); accessApi.permissions().then((r) => r.ok && setPerms(r.data)); }, [load]);

  function openCreate(row) {
    setModal({ mode: 'create', row, email: row.suggestedEmail || '', password: makePassword(),
      permissions: row.staffType === 'teacher' ? ['attendance', 'students'] : [] });
  }
  async function submit(e) {
    e.preventDefault();
    const m = modal;
    const r = m.mode === 'create'
      ? await accessApi.create({ staffId: m.row.staffId, email: m.email, password: m.password, permissions: m.permissions })
      : await accessApi.update(m.row.login.id, { password: m.password });
    if (!r.ok) return setModal({ ...m, error: r.data.error });
    setModal(null);
    setShown({ name: m.row.staffName, email: m.mode === 'create' ? m.email : m.row.login.email, password: m.password });
    load();
  }
  async function toggle(row) {
    const r = await accessApi.update(row.login.id, { active: !row.login.active });
    setMsg(r.ok ? `${row.staffName}'s login ${r.data.active ? 'enabled' : 'disabled'}.` : r.data.error);
    load();
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group={type === 'teacher' ? 'Teachers' : 'HR & Payroll'} title={type === 'teacher' ? 'Teacher App Logins' : 'Staff App Logins'}>
        <Link to="/erp/hr_access" className={btn.ghost}><ShieldCheck size={16} /> Staff Access</Link>
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">
        Give staff their own sign-in. They sign in at the school login with your School ID, their email and password, and see only the sections you allow.
      </p>
      {msg && <p className="mb-3 text-sm font-semibold text-brand">{msg}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide muted">
              {['Staff', 'Login email', 'Access', 'Last sign-in', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {!rows && <tr><td colSpan={6} className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></td></tr>}
            {rows?.length === 0 && <tr><td colSpan={6} className="p-10 text-center muted">No staff yet. <Link to="/erp/hr_staff" className="font-bold text-brand">Add staff</Link></td></tr>}
            {rows?.map((row) => (
              <tr key={row.staffId} className="border-t border-line dark:border-slate-800">
                <td className="px-4 py-2.5"><div className="flex items-center gap-3"><StaffAvatar s={{ type: row.staffType }} size={32} />
                  <div><Link to={`/erp/staff/${row.staffId}`} className="font-bold hover:text-brand">{row.staffName}</Link><p className="text-xs muted">{row.designation} · {row.staffNo}</p></div></div></td>
                <td className="px-4 py-2.5">{row.login?.email || <span className="muted">No login</span>}</td>
                <td className="px-4 py-2.5 text-xs">{row.login ? (row.login.permissions.length ? row.login.permissions.join(', ') : <span className="muted">Dashboard only</span>) : '—'}</td>
                <td className="px-4 py-2.5 text-xs">{row.login?.lastLogin ? lastSeen(row.login.lastLogin) : '—'}</td>
                <td className="px-4 py-2.5">
                  {!row.login ? '—' : row.staffStatus !== 'active' ? <span className="text-xs font-bold uppercase muted">Staff left</span>
                    : row.login.active ? <span className="text-xs font-bold uppercase text-kpi-green">Active</span> : <span className="text-xs font-bold uppercase text-kpi-red">Disabled</span>}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-1">
                    {!row.login ? (
                      <button onClick={() => openCreate(row)} disabled={row.staffStatus !== 'active'} className={`${btn.primary} px-3 py-1.5 text-xs`}><Key size={14} /> Create login</button>
                    ) : (
                      <>
                        <button onClick={() => setModal({ mode: 'reset', row, password: makePassword() })} className={`${btn.ghost} px-3 py-1.5 text-xs`}><ArrowsClockwise size={14} /> Reset password</button>
                        <button onClick={() => toggle(row)} className={`${row.login.active ? btn.danger : btn.ghost} px-3 py-1.5 text-xs`}>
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

      {modal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-label="Staff login">
          <form onSubmit={submit} className="card w-full max-w-md space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-black">{modal.mode === 'create' ? `Create login for ${modal.row.staffName}` : `Reset password for ${modal.row.staffName}`}</h3>
              <button type="button" onClick={() => setModal(null)} aria-label="Close"><X size={18} /></button>
            </div>
            {modal.mode === 'create' && (
              <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Email (sign-in name)</span>
                <input type="email" value={modal.email} onChange={(e) => setModal({ ...modal, email: e.target.value })} className={inputCls} required /></label>
            )}
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Temporary password</span>
              <div className="flex gap-2">
                <input value={modal.password} onChange={(e) => setModal({ ...modal, password: e.target.value })} className={`${inputCls} font-mono`} minLength={8} required />
                <button type="button" onClick={() => setModal({ ...modal, password: makePassword() })} className={`${btn.ghost} px-3`} title="New password" aria-label="Generate password"><ArrowsClockwise size={16} /></button>
              </div>
              <span className="mt-1 block text-xs muted">At least 8 characters. They can change it after signing in.</span></label>
            {modal.mode === 'create' && (
              <fieldset>
                <legend className="mb-1 text-xs font-bold uppercase">Access</legend>
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {perms.map((p) => (
                    <label key={p.key} className="flex items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-1" checked={modal.permissions.includes(p.key)}
                        onChange={(e) => setModal({ ...modal, permissions: e.target.checked ? [...modal.permissions, p.key] : modal.permissions.filter((x) => x !== p.key) })} />
                      {p.label}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs muted">Salaries, staff logins and school settings always stay principal-only.</p>
              </fieldset>
            )}
            {modal.error && <p className="text-sm font-semibold text-kpi-red">{modal.error}</p>}
            <button className={`${btn.primary} w-full justify-center`}><Key size={16} /> {modal.mode === 'create' ? 'Create login' : 'Set new password'}</button>
          </form>
        </div>
      )}

      {shown && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-label="Login details">
          <div className="card w-full max-w-md space-y-3 p-5">
            <h3 className="flex items-center gap-2 font-black"><CheckCircle size={20} weight="fill" className="text-kpi-green" /> Login ready for {shown.name}</h3>
            <p className="text-sm muted">Give these details to them privately. The password is shown only now.</p>
            <dl className="space-y-1 rounded-lg bg-page p-3 font-mono text-sm dark:bg-slate-800">
              <div className="flex justify-between gap-2"><dt className="muted">School ID</dt><dd>{JSON.parse(localStorage.getItem('session') || '{}').schoolId}</dd></div>
              <div className="flex justify-between gap-2"><dt className="muted">Email</dt><dd className="truncate">{shown.email}</dd></div>
              <div className="flex justify-between gap-2"><dt className="muted">Password</dt><dd>{shown.password}</dd></div>
            </dl>
            <div className="flex gap-2">
              <button onClick={() => navigator.clipboard?.writeText(`School ID: ${JSON.parse(localStorage.getItem('session') || '{}').schoolId}\nEmail: ${shown.email}\nPassword: ${shown.password}`)} className={`${btn.ghost} flex-1 justify-center`}><Copy size={16} /> Copy</button>
              <button onClick={() => setShown(null)} className={`${btn.primary} flex-1 justify-center`}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
