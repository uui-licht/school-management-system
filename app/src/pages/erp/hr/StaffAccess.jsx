import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SpinnerGap, FloppyDisk, CheckCircle, Key } from '@phosphor-icons/react';
import { accessApi } from '../../../lib/api';
import { PageHead, btn } from '../students/common';
import { StaffAvatar } from './StaffRegister';

/** Staff Access: tick which sections each staff login can open. Saved per person. */
export default function StaffAccess() {
  const [rows, setRows] = useState(null);
  const [perms, setPerms] = useState([]);
  const [edits, setEdits] = useState({});   // loginId -> permissions[]
  const [saving, setSaving] = useState(null);
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    accessApi.users().then((r) => setRows(r.ok ? r.data.filter((x) => x.login) : []));
    accessApi.permissions().then((r) => r.ok && setPerms(r.data));
  }, []);

  const current = (row) => edits[row.login.id] ?? row.login.permissions;
  const toggle = (row, key) => {
    const p = current(row);
    setEdits((e) => ({ ...e, [row.login.id]: p.includes(key) ? p.filter((x) => x !== key) : [...p, key] }));
    setSaved(null);
  };
  async function save(row) {
    setSaving(row.login.id);
    const r = await accessApi.update(row.login.id, { permissions: current(row) });
    setSaving(null);
    if (r.ok) {
      setRows((rs) => rs.map((x) => (x.login?.id === row.login.id ? { ...x, login: { ...x.login, permissions: r.data.permissions } } : x)));
      setEdits(({ [row.login.id]: _, ...rest }) => rest);
      setSaved(row.login.id);
    }
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group="HR & Payroll" title="Staff Access">
        <Link to="/erp/hr_credentials" className={btn.ghost}><Key size={16} /> Staff App Logins</Link>
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">Changes apply immediately, even for someone already signed in. Salaries, staff logins and settings are always principal-only.</p>

      {!rows ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : rows.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No staff logins yet. <Link to="/erp/hr_credentials" className="font-bold text-brand">Create one in Staff App Logins</Link></p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide muted">
                <th className="px-4 py-3 text-left font-semibold">Staff</th>
                {perms.map((p) => <th key={p.key} title={p.label} className="px-2 py-3 text-center font-semibold">{p.key}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const dirty = edits[row.login.id] !== undefined;
                return (
                  <tr key={row.login.id} className={`border-t border-line dark:border-slate-800 ${!row.login.active ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-2.5"><div className="flex items-center gap-3"><StaffAvatar s={{ type: row.staffType }} size={30} />
                      <div><p className="font-bold">{row.staffName}</p><p className="text-xs muted">{row.designation}{!row.login.active ? ' · login disabled' : ''}</p></div></div></td>
                    {perms.map((p) => (
                      <td key={p.key} className="px-2 py-2.5 text-center">
                        <input type="checkbox" aria-label={`${row.staffName}: ${p.label}`} checked={current(row).includes(p.key)} onChange={() => toggle(row, p.key)} className="h-4 w-4" />
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right">
                      {dirty ? (
                        <button onClick={() => save(row)} disabled={saving === row.login.id} className={`${btn.primary} px-3 py-1.5 text-xs`}>
                          {saving === row.login.id ? <SpinnerGap size={14} className="animate-spin" /> : <FloppyDisk size={14} />} Save
                        </button>
                      ) : saved === row.login.id ? <span className="inline-flex items-center gap-1 text-xs font-bold text-kpi-green"><CheckCircle size={14} weight="fill" /> Saved</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <dl className="grid gap-x-6 gap-y-1 border-t border-line p-4 text-xs sm:grid-cols-2 dark:border-slate-800">
            {perms.map((p) => <div key={p.key}><dt className="inline font-bold">{p.key}</dt> <dd className="inline muted">— {p.label}</dd></div>)}
          </dl>
        </div>
      )}
    </div>
  );
}
