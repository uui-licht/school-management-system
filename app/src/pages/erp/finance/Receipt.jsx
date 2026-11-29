import { Fragment } from 'react';
import { useCurrentSchool } from '../../../config/brand';
import { rs, monthLabel } from '../../../lib/financeApi';
import { classLabel } from '../../../data/classes';
import { fmtDate } from '../students/common';

/** Payment receipt (printable). */
export default function Receipt({ payment, challan }) {
  const me = useCurrentSchool();
  const st = challan.student || {};
  const rows = [
    ['Receipt No', `#${payment.receiptNo}`], ['Date', fmtDate(payment.paidOn)],
    ['Student', st.name], ["Father's Name", st.fatherName], ['Admission No', st.admissionNo], ['Class', classLabel(challan)],
    ['Fee Month', monthLabel(challan.month)], ['Challan No', `#${challan.challanNo}`], ['Method', payment.method[0].toUpperCase() + payment.method.slice(1)],
  ];
  return (
    <div className="mx-auto max-w-md rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-slate-900">
      <div className="border-b border-slate-200 pb-3 text-center">
        <p className="text-xl font-black uppercase italic">{me.schoolName}</p>
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Fee Receipt</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <Fragment key={k}><dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold">{v || '—'}</dd></Fragment>
        ))}
      </dl>
      <div className="mt-4 rounded-lg bg-slate-100 p-3 text-center">
        <p className="text-xs uppercase text-slate-500">Amount received</p>
        <p className="text-2xl font-black">{rs(payment.amount)}</p>
      </div>
      <p className="mt-3 flex justify-between text-sm"><span className="text-slate-500">Remaining balance on challan</span><b>{rs(challan.balance)}</b></p>
      {payment.note && <p className="mt-2 text-xs text-slate-500">Note: {payment.note}</p>}
      <p className="mt-8 text-right text-xs text-slate-500">______________________<br />Received by</p>
    </div>
  );
}
