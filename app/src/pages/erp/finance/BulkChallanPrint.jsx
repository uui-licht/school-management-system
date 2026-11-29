import { useEffect, useState } from 'react';
import { Printer, SpinnerGap } from '@phosphor-icons/react';
import { financeApi, rs, thisMonth, monthLabel } from '../../../lib/financeApi';
import { CLASSES, SECTIONS, classLabel } from '../../../data/classes';
import { useCurrentSchool } from '../../../config/brand';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

// Standard Pakistani 3-part challan: School copy / Bank copy / Student copy, side by side on A4 landscape-ish width.
const COPIES = ['School Copy', 'Bank Copy', 'Student Copy'];

function ChallanCopy({ c, copy, schoolName }) {
  return (
    <div className="flex flex-col border border-slate-400 p-2 text-[10px] leading-tight text-slate-900">
      <p className="text-center text-xs font-black uppercase">{schoolName}</p>
      <p className="mb-1 text-center text-[9px] font-bold uppercase tracking-wider text-slate-500">{copy}</p>
      <div className="grid grid-cols-2 gap-x-1 border-y border-slate-300 py-1">
        <span>Challan #</span><b className="text-right">{c.challanNo}</b>
        <span>Month</span><b className="text-right">{monthLabel(c.month)}</b>
        <span>Issue</span><span className="text-right">{fmtDate(c.issueDate)}</span>
        <span>Due</span><b className="text-right">{fmtDate(c.dueDate)}</b>
      </div>
      <div className="py-1">
        <p><b>{c.student.name}</b></p>
        <p>{c.student.fatherName}</p>
        <p>{classLabel(c)} · Adm {c.student.admissionNo}{c.student.rollNo ? ` · Roll ${c.student.rollNo}` : ''}</p>
      </div>
      <table className="w-full border-t border-slate-300">
        <tbody>
          {c.items.map((i) => <tr key={i.head}><td>{i.head}</td><td className="text-right">{rs(i.amount)}</td></tr>)}
          {c.discount > 0 && <tr><td>Discount</td><td className="text-right">-{rs(c.discount)}</td></tr>}
          {c.paid > 0 && <tr><td>Paid</td><td className="text-right">-{rs(c.paid)}</td></tr>}
          <tr className="border-t border-slate-400 font-black"><td>Payable</td><td className="text-right">{rs(c.balance)}</td></tr>
        </tbody>
      </table>
      <p className="mt-auto pt-4 text-right text-[9px] text-slate-500">Signature / Stamp ______</p>
    </div>
  );
}

export default function BulkChallanPrint() {
  const me = useCurrentSchool();
  const [f, setF] = useState({ month: thisMonth(), className: '', section: '', unpaidOnly: true });
  const [items, setItems] = useState(null);

  useEffect(() => {
    setItems(null);
    financeApi.challans({ month: f.month, className: f.className, section: f.section, status: f.unpaidOnly ? 'outstanding' : '', limit: 2000 })
      .then((r) => setItems(r.ok ? r.data.items : []));
  }, [f]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Finance" title="Bulk Challan Print">
        <button disabled={!items?.length} onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print {items?.length || 0} challan(s)</button>
      </PageHead>
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <input type="month" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} className={`${inputCls} sm:!w-44`} aria-label="Month" />
        <select value={f.className} onChange={(e) => setF({ ...f, className: e.target.value })} className={`${inputCls} sm:!w-44`} aria-label="Class">
          <option value="">All classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={`${inputCls} sm:!w-36`} aria-label="Section">
          <option value="">All sections</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={f.unpaidOnly} onChange={(e) => setF({ ...f, unpaidOnly: e.target.checked })} /> Only unpaid / partial
        </label>
      </div>

      {!items ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : items.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No challans for {monthLabel(f.month)}. Generate them in Fee Generation.</p>
      ) : (
        <div className="print-area space-y-4 rounded-xl bg-white p-4">
          {items.map((c, i) => (
            <div key={c.id} className={`avoid-break grid grid-cols-3 gap-2 ${(i + 1) % 3 === 0 ? 'page-break' : ''}`}>
              {COPIES.map((copy) => <ChallanCopy key={copy} c={c} copy={copy} schoolName={me.schoolName} />)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
