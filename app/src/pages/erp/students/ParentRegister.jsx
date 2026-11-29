import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Key, SpinnerGap, ArrowsClockwise, Prohibit, CheckCircle, MagnifyingGlass, WhatsappLogo } from '@phosphor-icons/react';
import { accessApi, getSession } from '../../../lib/api';
import { classLabel } from '../../../data/classes';
import { PageHead, btn, inputCls } from './common';
import { CredentialSlips } from './StudentLogins';

/**
 * Parents → Parent Register. A parent is identified by the guardian phone on their children's records,
 * so brothers and sisters with the same phone are grouped together automatically.
 */
export default function ParentRegister() {
  const session = getSession();
  const isPrincipal = session?.role === 'principal';
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [slips, setSlips] = useState(null);
  const [msg, setMsg] = useState('');
  const [denied, setDenied] = useState(false);

  const load = useCallback(() => accessApi.parents().then((r) => { if (r.status === 403) setDenied(true); setRows(r.ok ? r.data : []); }), []);
  useEffect(() => { load(); }, [load]);

  async function create(p) {
    const r = await accessApi.createParent(p.phone);
    if (!r.ok) return setMsg(r.data.error);
    setSlips([{ name: p.parentName, detail: p.children.map((c) => c.name).join(', '), loginId: r.data.loginId, password: r.data.password }]);
    load();
  }
  async function reset(p) {
    const r = await accessApi.resetPortal(p.login.id);
    if (!r.ok) return setMsg(r.data.error);
    setSlips([{ name: p.parentName, detail: p.children.map((c) => c.name).join(', '), loginId: r.data.loginId, password: r.data.password }]);
  }
  async function toggleActive(p) {
    const r = await accessApi.update(p.login.id, { active: !p.login.active });
    setMsg(r.ok ? `Login ${r.data.active ? 'enabled' : 'disabled'}.` : r.data.error);
    load();
  }

  if (denied || !isPrincipal) {
    return <p className="card mx-auto mt-10 max-w-md p-10 text-center text-sm muted">Only the principal can manage parent logins.</p>;
  }
  const t = q.trim().toLowerCase();
  const shown = (rows || []).filter((p) => !t || p.parentName.toLowerCase().includes(t) || p.phone.includes(t.replace(/\D/g, '') || '~') || p.children.some((c) => c.name.toLowerCase().includes(t)));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Parents" title="Parent Register">
        <Link to="/erp/students_credentials" className={btn.ghost}><Key size={16} /> Student logins</Link>
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">Parents are grouped by the guardian phone on their children's admission records. A parent signs in with your School ID, <b>their phone number</b> and password, and sees all their children.</p>
      <label className="relative mb-4 block">
        <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search parent, child or phone…" className={`${inputCls} pl-9`} />
      </label>
      {msg && <p className="mb-3 text-sm font-semibold text-brand">{msg}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide muted">{['Parent', 'Phone (sign-in ID)', 'Children', 'Login', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {!rows && <tr><td colSpan={5} className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></td></tr>}
            {rows && shown.length === 0 && <tr><td colSpan={5} className="p-10 text-center muted">No parents found.</td></tr>}
            {shown.map((p) => (
              <tr key={p.phone} className="border-t border-line align-top dark:border-slate-800">
                <td className="px-4 py-2.5 font-bold">{p.parentName}</td>
                <td className="px-4 py-2.5">
                  <span className="font-mono text-xs">{p.phone}</span>
                  <a href={`https://wa.me/${p.phone.slice(1)}`} target="_blank" rel="noreferrer" className="ml-2 inline-flex text-[#25D366]" aria-label="WhatsApp"><WhatsappLogo size={16} /></a>
                </td>
                <td className="px-4 py-2.5">
                  {p.children.map((c) => <p key={c.id}><Link to={`/erp/students/${c.id}`} className="hover:text-brand">{c.name}</Link> <span className="text-xs muted">{classLabel(c)}</span></p>)}
                </td>
                <td className="px-4 py-2.5">{!p.login ? <span className="muted">No login</span> : p.login.active
                  ? <span className="text-xs font-bold uppercase text-kpi-green">Active</span> : <span className="text-xs font-bold uppercase text-kpi-red">Disabled</span>}</td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-1">
                    {!p.login ? (
                      <button onClick={() => create(p)} className={`${btn.primary} px-3 py-1.5 text-xs`}><Key size={14} /> Create login</button>
                    ) : (
                      <>
                        <button onClick={() => reset(p)} className={`${btn.ghost} px-3 py-1.5 text-xs`}><ArrowsClockwise size={14} /> Reset</button>
                        <button onClick={() => toggleActive(p)} className={`${p.login.active ? btn.danger : btn.ghost} px-3 py-1.5 text-xs`}>
                          {p.login.active ? <><Prohibit size={14} /> Disable</> : <><CheckCircle size={14} /> Enable</>}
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
      {slips && <CredentialSlips items={slips} schoolId={session?.schoolId} kind="Parent" onClose={() => setSlips(null)} />}
    </div>
  );
}
