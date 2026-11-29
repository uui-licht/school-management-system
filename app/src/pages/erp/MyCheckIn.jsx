import { useEffect, useState } from 'react';
import { SignIn, SignOut, Clock } from '@phosphor-icons/react';
import { myAttendanceApi } from '../../lib/api';
import { btn } from './students/common';

const LABEL = { present: ['Present', 'text-kpi-green'], late: ['Late', 'text-[#B7791F]'], absent: ['Absent', 'text-kpi-red'], leave: ['On leave', 'text-kpi-blue'] };

/** Staff home: today's attendance and (if the principal allows it) self check-in / check-out. */
export default function MyCheckIn() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { myAttendanceApi.get().then((r) => r.ok && setD(r.data)); }, []);
  if (!d) return null; // not linked to a staff record, or still loading
  async function act(fn) {
    setBusy(true); setError('');
    const r = await fn();
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    setD(r.data);
  }
  const t = d.today;
  const m = d.month;
  return (
    <section className="card flex flex-wrap items-center gap-4 p-4">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-brand/10 text-brand"><Clock size={22} /></span>
      <div className="min-w-0 flex-1">
        <p className="font-black">My attendance today</p>
        <p className="text-sm muted">
          {t ? <><b className={LABEL[t.status][1]}>{LABEL[t.status][0]}</b>{t.checkIn ? ` · in ${t.checkIn}` : ''}{t.checkOut ? ` · out ${t.checkOut}` : ''}</> : 'Not marked yet'}
          {' · '}This month: {m.present || 0} present, {m.late || 0} late, {m.absent || 0} absent, {m.leave || 0} leave
        </p>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
      </div>
      {d.enabled && (!t?.checkIn ? (
        <button disabled={busy || ['absent', 'leave'].includes(t?.status)} onClick={() => act(myAttendanceApi.checkIn)} className={btn.primary}><SignIn size={16} /> Check in</button>
      ) : !t.checkOut ? (
        <button disabled={busy} onClick={() => act(myAttendanceApi.checkOut)} className={btn.ghost}><SignOut size={16} /> Check out</button>
      ) : null)}
      {d.enabled && !t?.checkIn && <p className="w-full text-xs muted">School starts at {d.startTime}; checking in after {d.startTime} + {d.graceMinutes} min counts as Late.</p>}
    </section>
  );
}
