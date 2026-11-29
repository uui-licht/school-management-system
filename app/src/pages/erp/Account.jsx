import { useState } from 'react';
import { LockSimple, CheckCircle, SpinnerGap } from '@phosphor-icons/react';
import { changePassword, getSession } from '../../lib/api';
import { PageHead, btn, inputCls } from './students/common';

/** My Account: change own password. */
export default function Account() {
  const s = getSession();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if (f.next.length < 8) return setMsg({ ok: false, text: 'New password must be at least 8 characters.' });
    if (f.next !== f.confirm) return setMsg({ ok: false, text: 'New passwords do not match.' });
    setBusy(true);
    const r = await changePassword(f.current, f.next);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setF({ current: '', next: '', confirm: '' });
    setMsg({ ok: true, text: 'Password changed.' });
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="mx-auto max-w-md">
      <PageHead group="Account" title="My Account" />
      <div className="card mb-4 p-5 text-sm">
        <p className="font-bold">{s?.name}</p>
        <p className="muted capitalize">{s?.role} · {s?.schoolName} ({s?.schoolId})</p>
      </div>
      <form onSubmit={submit} className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-black"><LockSimple size={18} /> Change password</h2>
        {[['current', 'Current password'], ['next', 'New password'], ['confirm', 'Confirm new password']].map(([k, l]) => (
          <label key={k} className="block"><span className="mb-1 block text-xs font-bold uppercase">{l}</span>
            <input type="password" value={f[k]} onChange={set(k)} autoComplete={k === 'current' ? 'current-password' : 'new-password'} className={inputCls} /></label>
        ))}
        {msg && <p className={`flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>}
        <button disabled={busy} className={`${btn.primary} w-full justify-center`}>{busy && <SpinnerGap size={16} className="animate-spin" />} Change password</button>
      </form>
    </div>
  );
}
