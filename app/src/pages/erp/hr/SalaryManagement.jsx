import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lightning, SpinnerGap, Printer, PencilSimple, Money, Trash, X, CheckCircle, Lock } from '@phosphor-icons/react';
import { staffApi } from '../../../lib/staffApi';
import { rs, thisMonth, monthLabel, localToday } from '../../../lib/financeApi';
import { getSession } from '../../../lib/api';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

function Payslip({ p, schoolName }) {
  const rows = [['Basic Salary', p.basic], ['Allowances', p.allowances]];
  const ded = [[`Absent days (${p.absentDays})`, p.absentDeduction], ['Other deductions', p.deductions]];
  return (
    <div className="mx-auto max-w-lg rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-slate-900">
      <div className="border-b border-slate-200 pb-3 text-center">
        <p className="text-xl font-black uppercase italic">{schoolName}</p>
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Salary Slip · {monthLabel(p.month)}</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
        {[['Name', p.staff.name], ['Staff No', p.staff.staffNo], ['Designation', p.staff.designation], ['CNIC', p.staff.cnic], ['Bank Account', p.staff.bankAccount]].map(([k, v]) => (
          <Fragment key={k}><dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold">{v || '—'}</dd></Fragment>
        ))}
      </dl>
      <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div><p className="mb-1 text-xs font-bold uppercase text-slate-500">Earnings</p>{rows.map(([k, v]) => <p key={k} className="flex justify-between"><span>{k}</span><span>{rs(v)}</span></p>)}
          <p className="mt-1 flex justify-between border-t pt-1 font-bold"><span>Gross</span><span>{rs(p.gross)}</span></p></div>
        <div><p className="mb-1 text-xs font-bold uppercase text-slate-500">Deductions</p>{ded.map(([k, v]) => <p key={k} className="flex justify-between"><span>{k}</span><span>{rs(v)}</span></p>)}
          <p className="mt-1 flex justify-between border-t pt-1 font-bold"><span>Total</span><span>{rs(p.absentDeduction + p.deductions)}</span></p></div>
      </div>
      <div className="mt-4 rounded-lg bg-slate-100 p-3 text-center"><p className="text-xs uppercase text-slate-500">Net Pay</p><p className="text-2xl font-black">{rs(p.net)}</p></div>
      <p className="mt-2 text-center text-xs text-slate-500">{p.status === 'paid' ? `Paid on ${fmtDate(p.paidOn)} by ${p.method}` : 'Not paid yet'}{p.note ? ` · ${p.note}` : ''}</p>
      <div className="mt-8 flex justify-between text-xs text-slate-500"><span>______________<br />Employee</span><span className="text-right">______________<br />Principal</span></div>
    </div>
  );
}

export default function SalaryManagement() {
  const me = useCurrentSchool();
  const isPrincipal = getSession()?.role === 'principal';
  const [month, setMonth] = useState(thisMonth());
  const [data, setData] = useState(null);
  const [deduct, setDeduct] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(null);   // {slip, allowances, deductions, absentDeduction, note}
  const [pay, setPay] = useState(null);     // {slip, paidOn, method}
  const [slip, setSlip] = useState(null);   // payslip to print

  const load = useCallback(() => {
    setData(null);
    staffApi.payroll(month).then((r) => (r.ok ? setData(r.data) : setMsg({ ok: false, text: r.data.error })));
  }, [month]);
  useEffect(() => { if (isPrincipal) load(); }, [load, isPrincipal]);

  if (!isPrincipal) {
    return <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-2 p-10 text-center"><Lock size={36} className="text-brand" /><p className="font-bold">Only the principal can manage salaries.</p></div>;
  }

  async function generate() {
    setBusy(true); setMsg(null);
    const r = await staffApi.generatePayroll(month, deduct);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: `Created ${r.data.created} salary slip(s).` } : { ok: false, text: r.data.error });
    load();
  }
  async function saveEdit(e) {
    e.preventDefault();
    const r = await staffApi.updateSlip(edit.slip.id, { allowances: Number(edit.allowances || 0), deductions: Number(edit.deductions || 0), absentDeduction: Number(edit.absentDeduction || 0), note: edit.note });
    if (!r.ok) return setEdit({ ...edit, error: r.data.error });
    setEdit(null); load();
  }
  async function savePay(e) {
    e.preventDefault();
    const r = await staffApi.paySlip(pay.slip.id, { paidOn: pay.paidOn, method: pay.method });
    if (!r.ok) return setPay({ ...pay, error: r.data.error });
    setPay(null); setSlip(r.data); load();
  }
  async function remove(p) {
    if (!confirm(`Remove ${p.staff.name}'s unpaid salary slip for ${monthLabel(month)}?`)) return;
    const r = await staffApi.removeSlip(p.id);
    if (!r.ok) setMsg({ ok: false, text: r.data.error });
    load();
  }
  const num = (v) => v.replace(/\D/g, '').slice(0, 8);

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group="HR & Payroll" title="Salary Management">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} className={`${inputCls} sm:!w-44`} aria-label="Month" />
      </PageHead>

      {!data ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            {[['Salary slips', data.slips.length], ['Gross', rs(data.totals.gross)], ['Net payable', rs(data.totals.net)], ['Paid', rs(data.totals.paid)]].map(([k, v]) => (
              <div key={k} className="card p-3"><p className="text-xs muted">{k}</p><p className="text-xl font-black">{v}</p></div>
            ))}
          </div>

          {data.notGenerated > 0 && (
            <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
              <p className="flex-1 text-sm"><b>{data.notGenerated}</b> active staff member(s) have no salary slip for {monthLabel(month)}.</p>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} /> Deduct absent days (from Staff Attendance)</label>
              <button onClick={generate} disabled={busy} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <Lightning size={16} weight="fill" />} Generate Salaries</button>
            </div>
          )}
          {msg && <p className={`mb-3 flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>}

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide muted">
                  {['Staff', 'Basic', 'Allowances', 'Absent', 'Deductions', 'Net', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.slips.length === 0 && <tr><td colSpan={8} className="p-10 text-center muted">No salary slips for {monthLabel(month)} yet. {data.notGenerated === 0 && <Link to="/erp/hr_staff" className="font-bold text-brand">Add staff first</Link>}</td></tr>}
                {data.slips.map((p) => (
                  <tr key={p.id} className="border-t border-line dark:border-slate-800">
                    <td className="px-4 py-2.5"><Link to={`/erp/staff/${p.staffId}`} className="font-bold hover:text-brand">{p.staff.name}</Link><br /><span className="text-xs muted">{p.staff.designation} · {p.staff.staffNo}</span></td>
                    <td className="px-4 py-2.5">{rs(p.basic)}</td>
                    <td className="px-4 py-2.5">{rs(p.allowances)}</td>
                    <td className="px-4 py-2.5">{p.absentDays ? `${p.absentDays} day(s) · ${rs(p.absentDeduction)}` : '—'}</td>
                    <td className="px-4 py-2.5">{p.deductions ? rs(p.deductions) : '—'}</td>
                    <td className="px-4 py-2.5 font-black">{rs(p.net)}</td>
                    <td className="px-4 py-2.5">{p.status === 'paid'
                      ? <span className="text-xs font-bold uppercase text-kpi-green">Paid {fmtDate(p.paidOn)}</span>
                      : <span className="text-xs font-bold uppercase text-kpi-red">Unpaid</span>}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setSlip(p)} className={`${btn.ghost} px-2`} title="Salary slip" aria-label="Salary slip"><Printer size={16} /></button>
                        {p.status === 'unpaid' && (
                          <>
                            <button onClick={() => setEdit({ slip: p, allowances: String(p.allowances), deductions: String(p.deductions), absentDeduction: String(p.absentDeduction), note: p.note || '' })} className={`${btn.ghost} px-2`} title="Adjust" aria-label="Adjust"><PencilSimple size={16} /></button>
                            <button onClick={() => remove(p)} className={`${btn.ghost} px-2`} title="Remove" aria-label="Remove"><Trash size={16} /></button>
                            <button onClick={() => setPay({ slip: p, paidOn: localToday(), method: 'bank' })} className={`${btn.primary} px-3 py-1.5 text-xs`}><Money size={14} /> Pay</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-label="Adjust salary">
          <form onSubmit={saveEdit} className="card w-full max-w-sm space-y-3 p-5">
            <div className="flex items-center justify-between"><h3 className="font-black">Adjust: {edit.slip.staff.name}</h3><button type="button" onClick={() => setEdit(null)} aria-label="Close"><X size={18} /></button></div>
            {[['allowances', 'Allowances'], ['absentDeduction', `Absent deduction (${edit.slip.absentDays} day(s))`], ['deductions', 'Other deductions (advance, fine…)']].map(([k, l]) => (
              <label key={k} className="block"><span className="mb-1 block text-xs font-bold uppercase">{l}</span><input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: num(e.target.value) })} inputMode="numeric" className={inputCls} /></label>
            ))}
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Note</span><input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} className={inputCls} /></label>
            <p className="text-sm">Net: <b>{rs(edit.slip.basic + Number(edit.allowances || 0) - Number(edit.absentDeduction || 0) - Number(edit.deductions || 0))}</b></p>
            {edit.error && <p className="text-sm font-semibold text-kpi-red">{edit.error}</p>}
            <button className={`${btn.primary} w-full justify-center`}>Save</button>
          </form>
        </div>
      )}

      {pay && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-label="Pay salary">
          <form onSubmit={savePay} className="card w-full max-w-sm space-y-3 p-5">
            <div className="flex items-center justify-between"><h3 className="font-black">Pay {rs(pay.slip.net)} to {pay.slip.staff.name}</h3><button type="button" onClick={() => setPay(null)} aria-label="Close"><X size={18} /></button></div>
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Date</span><input type="date" max={localToday()} value={pay.paidOn} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} className={inputCls} /></label>
            <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Method</span>
              <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} className={inputCls}><option value="bank">Bank</option><option value="cash">Cash</option><option value="online">Online</option></select></label>
            <p className="text-xs muted">After paying, the slip is locked and can't be edited.</p>
            {pay.error && <p className="text-sm font-semibold text-kpi-red">{pay.error}</p>}
            <button className={`${btn.primary} w-full justify-center`}><Money size={16} /> Mark as paid</button>
          </form>
        </div>
      )}

      {slip && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Salary slip">
          <div className="w-full max-w-lg">
            <div className="print-area"><Payslip p={slip} schoolName={me.schoolName} /></div>
            <div className="mt-3 flex justify-center gap-2">
              <button onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print</button>
              <button onClick={() => setSlip(null)} className={btn.ghost}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
