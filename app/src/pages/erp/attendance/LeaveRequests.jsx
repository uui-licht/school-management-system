import { useCallback, useEffect, useState } from 'react';
import { SpinnerGap, Check, X, Phone } from '@phosphor-icons/react';
import { leavesApi, LEAVE_TYPES, LEAVE_STATUS } from '../../../lib/api';
import { CLASSES } from '../../../data/classes';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const TABS = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']];

/** Attendance → Leave Requests: leave applied by students/parents in the app. */
export default function LeaveRequests() {
  const [status, setStatus] = useState('pending');
  const [className, setClassName] = useState('');
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [rejecting, setRejecting] = useState(null); // { id, note }
  const load = useCallback(() => leavesApi.list({ status, className }).then((r) => (r.ok ? setData(r.data) : setMsg({ ok: false, text: r.data.error }))), [status, className]);
  useEffect(() => { load(); }, [load]);

  async function review(l, st, note) {
    const r = await leavesApi.review(l.id, st, note);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setRejecting(null);
    setMsg({ ok: true, text: st === 'approved'
      ? `Approved leave for ${l.student.name}.${r.data.attendanceUpdated ? ` ${r.data.attendanceUpdated} absent day(s) changed to Leave.` : ''} Manual Entry will mark these days as Leave.`
      : `Rejected. ${l.student.name}'s family can see the reason in the app.` });
    load();
  }

  return (
    <div>
      <PageHead group="Attendance" title="Leave Requests" />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="card p-4"><p className="text-xs font-bold uppercase muted">Waiting for a decision</p><p className="text-2xl font-black text-kpi-amber">{data?.pending ?? '—'}</p></div>
        <div className="card p-4"><p className="text-xs font-bold uppercase muted">On leave today</p><p className="text-2xl font-black text-brand">{data?.onLeaveToday ?? '—'}</p></div>
      </div>
      <div className="card mb-4 flex flex-wrap items-center gap-2 p-3">
        <div className="flex rounded-lg bg-page p-1 dark:bg-slate-800">
          {TABS.map(([k, v]) => (
            <button key={k || 'all'} onClick={() => setStatus(k)} className={`rounded-md px-3 py-1.5 text-sm font-bold ${status === k ? 'bg-white text-brand shadow-card dark:bg-slate-900' : 'muted'}`}>
              {v}{k === 'pending' && data?.pending ? ` (${data.pending})` : ''}</button>
          ))}
        </div>
        <select value={className} onChange={(e) => setClassName(e.target.value)} className={`${inputCls} sm:!w-44`} aria-label="Class">
          <option value="">All classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {!data ? <SpinnerGap size={22} className="animate-spin text-brand" /> : data.items.length === 0 ? (
        <div className="card p-8 text-center text-sm muted">{status === 'pending' ? 'No leave requests waiting.' : 'Nothing here.'} Students and parents apply from the app (Tools → Leaves).</div>
      ) : (
        <div className="space-y-3">
          {data.items.map((l) => (
            <div key={l.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-black">{l.student.name} <span className="text-sm font-normal muted">· {l.student.className}{l.student.section ? ` – ${l.student.section}` : ''} · {l.student.admissionNo}</span></p>
                  <p className="text-sm font-bold text-brand">{l.fromDate === l.toDate ? fmtDate(l.fromDate) : `${fmtDate(l.fromDate)} – ${fmtDate(l.toDate)}`} · {l.days} day{l.days > 1 ? 's' : ''} · {LEAVE_TYPES[l.type]}</p>
                  <p className="mt-1 whitespace-pre-line text-sm">{l.reason}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs muted">
                    <span>Applied by {l.appliedBy || '—'} on {fmtDate(l.createdAt.slice(0, 10))}</span>
                    <a href={`tel:${l.student.guardianPhone}`} className="inline-flex items-center gap-1 font-bold text-brand"><Phone size={12} /> {l.student.guardianPhone}</a>
                  </p>
                  {l.status === 'cancelled' && <p className="mt-1 text-xs muted">Withdrawn by the student / parent{l.reviewedBy ? ` (had been approved by ${l.reviewedBy})` : ''}</p>}
                  {['approved', 'rejected'].includes(l.status) && l.reviewedBy && <p className="mt-1 text-xs muted">{LEAVE_STATUS[l.status][0]} by {l.reviewedBy}{l.reviewNote ? ` — "${l.reviewNote}"` : ''}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${LEAVE_STATUS[l.status][1]}`}>{LEAVE_STATUS[l.status][0]}</span>
                  {l.status === 'pending' && rejecting?.id !== l.id && (
                    <div className="flex gap-2">
                      <button onClick={() => review(l, 'approved')} className={`${btn.primary} px-3 py-1.5 text-xs`}><Check size={14} /> Approve</button>
                      <button onClick={() => setRejecting({ id: l.id, note: '' })} className={`${btn.ghost} px-3 py-1.5 text-xs text-kpi-red`}><X size={14} /> Reject</button>
                    </div>
                  )}
                </div>
              </div>
              {rejecting?.id === l.id && (
                <form onSubmit={(e) => { e.preventDefault(); review(l, 'rejected', rejecting.note); }} className="mt-3 flex flex-wrap gap-2">
                  <input autoFocus value={rejecting.note} onChange={(e) => setRejecting({ ...rejecting, note: e.target.value })} placeholder="Reason (the family will see this)" className={`${inputCls} flex-1`} />
                  <button disabled={!rejecting.note.trim()} className={`${btn.danger} px-3 py-1.5 text-xs`}>Reject</button>
                  <button type="button" onClick={() => setRejecting(null)} className={`${btn.ghost} px-3 py-1.5 text-xs`}>Cancel</button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
