import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell } from 'recharts';
import { Wallet, Receipt as ReceiptIcon, WarningCircle, CalendarCheck, SpinnerGap, Lightning, Sliders } from '@phosphor-icons/react';
import { financeApi, rs, thisMonth, monthLabel } from '../../../lib/financeApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

export default function FeeDashboard() {
  const [month, setMonth] = useState(thisMonth());
  const [s, setS] = useState(null);
  const [recent, setRecent] = useState(null);

  useEffect(() => { setS(null); financeApi.summary(month).then((r) => setS(r.ok ? r.data : null)); }, [month]);
  useEffect(() => { financeApi.payments({ limit: 8 }).then((r) => setRecent(r.ok ? r.data : [])); }, []);

  const rate = s && s.billed.net ? Math.round((s.billed.paid / s.billed.net) * 100) : 0;
  const pie = s ? [
    { name: 'Paid', value: s.billed.paidCount, color: '#27AE60' },
    { name: 'Partial', value: s.billed.partialCount, color: '#F2A516' },
    { name: 'Unpaid', value: s.billed.unpaidCount, color: '#E53945' },
  ] : [];

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <PageHead group="Finance" title="Fee Dashboard">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} className={`${inputCls} sm:!w-44`} aria-label="Month" />
        <Link to="/erp/fees_generate" className={btn.ghost}><Lightning size={16} /> Generate</Link>
        <Link to="/erp/fees_collect" className={btn.primary}><Wallet size={16} /> Collect Fee</Link>
      </PageHead>

      {!s ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              [ReceiptIcon, `Billed for ${monthLabel(month)}`, rs(s.billed.net), `${s.billed.count} challans`, 'bg-kpi-blue'],
              [Wallet, 'Collected (this month\'s challans)', rs(s.billed.paid), `${rate}% collection rate`, 'bg-kpi-green'],
              [CalendarCheck, 'Received today', rs(s.collectedToday), `${rs(s.collectedThisMonth)} received this month`, 'bg-kpi-purple'],
              [WarningCircle, 'Overdue (all months)', rs(s.overdue.amount), `${s.overdue.count} challans past due`, 'bg-kpi-red'],
            ].map(([I, label, v, sub, bg]) => (
              <div key={label} className={`rounded-xl p-4 text-white shadow-card ${bg}`}>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase text-white/85"><I size={18} weight="fill" />{label}</div>
                <p className="mt-2 text-2xl font-black">{v}</p>
                <p className="text-xs text-white/85">{sub}</p>
              </div>
            ))}
          </div>

          {s.billed.count === 0 ? (
            <div className="card flex flex-col items-center gap-3 p-10 text-center">
              <p className="font-bold">No challans for {monthLabel(month)} yet.</p>
              <div className="flex gap-2">
                <Link to="/erp/fees_structure" className={btn.ghost}><Sliders size={16} /> Fee Structure</Link>
                <Link to="/erp/fees_generate" className={btn.primary}><Lightning size={16} /> Generate Challans</Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              <section className="card p-4 lg:col-span-2">
                <h3 className="card-title mb-2">Billed vs collected by class</h3>
                <div className="h-72">
                  <ResponsiveContainer>
                    <BarChart data={s.byClass}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#E6EAF2" />
                      <XAxis dataKey="className" tickLine={false} axisLine={false} fontSize={11} />
                      <YAxis tickLine={false} axisLine={false} fontSize={11} width={56} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} />
                      <Tooltip formatter={(v) => rs(v)} />
                      <Legend iconType="circle" />
                      <Bar dataKey="net" name="Billed" fill="#2F80ED" radius={[6, 6, 0, 0]} maxBarSize={36} />
                      <Bar dataKey="paid" name="Collected" fill="#27AE60" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <section className="card p-4">
                <h3 className="card-title mb-2">Challan status</h3>
                <div className="h-72">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={pie} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="80%" paddingAngle={2}>
                        {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
                      </Pie>
                      <Tooltip />
                      <Legend iconType="circle" />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>
          )}

          <section className="card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3 dark:border-slate-800">
              <h3 className="card-title">Recent payments</h3>
              <Link to="/erp/fees_paid" className="text-xs font-bold uppercase text-brand">Paid fees</Link>
            </div>
            {!recent?.length ? (
              <p className="p-6 text-center text-sm muted">No payments yet.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {recent.map((p) => (
                    <tr key={p.id} className="border-b border-line last:border-0 dark:border-slate-800">
                      <td className="px-4 py-2 font-mono text-xs">#{p.receiptNo}</td>
                      <td className="px-4 py-2"><Link to={`/erp/fees_ledger?studentId=${p.studentId}`} className="font-bold hover:text-brand">{p.studentName}</Link> <span className="text-xs muted">{p.className}</span></td>
                      <td className="px-4 py-2 muted">{monthLabel(p.month)}</td>
                      <td className="px-4 py-2 capitalize">{p.method}</td>
                      <td className="px-4 py-2">{fmtDate(p.paidOn)}</td>
                      <td className="px-4 py-2 text-right font-bold">{rs(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
