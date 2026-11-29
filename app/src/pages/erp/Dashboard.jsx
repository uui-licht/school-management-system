import { useEffect, useState } from 'react';
import { studentsApi } from '../../lib/studentsApi';
import { financeApi, rs } from '../../lib/financeApi';
import { attendanceApi } from '../../lib/attendanceApi';
import { staffApi } from '../../lib/staffApi';
import { getSession, commApi, expensesApi } from '../../lib/api';

const ALERT_COLOR = { notice: '#2F80ED', event: '#7B3FE4', holiday: '#27AE60', exam: '#F2A516', fee: '#E53945' };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
import StaffHome from './StaffHome';
import { classLabel } from '../../data/classes';
import { Link, useNavigate } from 'react-router-dom';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line } from 'recharts';
import { CaretDown, DotsThreeVertical, Globe } from '@phosphor-icons/react';
import { KpiCard, MiniStat, Panel, Badge, EmptyState } from '../../components/ui';
import { kpis, miniStats, sparkStat, collection, feesSummary, admissions, statStrip, feeList } from '../../data/dashboard';
import { brand, useCurrentSchool } from '../../config/brand';

const today = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

function MoreMenu() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900">
        More <CaretDown size={12} />
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-48 rounded-lg border border-line bg-white p-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {/* MORE links to the existing modules only. */}
          <Link to="/erp/students_admissions" className="block rounded px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">New Admission</Link>
          <Link to="/erp/fees_collect" className="block rounded px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">Collect Fee</Link>
          <Link to="/erp/settings_design" className="block rounded px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">Design Center</Link>
        </div>
      )}
    </div>
  );
}

// Staff and teachers get a simple home with only the sections they may open
// (the full dashboard needs data from every module).
export default function Dashboard() {
  return getSession()?.role === 'principal' ? <PrincipalDashboard /> : <StaffHome />;
}

function PrincipalDashboard() {
  const me = useCurrentSchool();
  const nav = useNavigate();
  // Real numbers from the Students module; other tiles stay sample until their modules exist.
  const [st, setSt] = useState(null);
  useEffect(() => { studentsApi.stats().then((r) => r.ok && setSt(r.data)); }, []);
  // Real numbers from the Finance module (fees) and the Expenses module (logged expenses + salaries paid).
  const [fin, setFin] = useState(null);
  const [dueList, setDueList] = useState(null);
  const [att, setAtt] = useState(null);
  const [hr, setHr] = useState(null);
  const [comm, setComm] = useState(null);
  const [exp, setExp] = useState(null);
  useEffect(() => {
    financeApi.summary().then((r) => r.ok && setFin(r.data));
    commApi.summary().then((r) => r.ok && setComm(r.data));
    expensesApi.summary().then((r) => r.ok && setExp(r.data));
    staffApi.stats().then((r) => r.ok && setHr(r.data));
    attendanceApi.summary().then((r) => r.ok && setAtt(r.data));
    financeApi.challans({ status: 'outstanding', limit: 5 }).then((r) => r.ok && setDueList(r.data.items));
  }, []);
  const short = (n) => (n >= 1000 ? `Rs. ${Math.round(n / 100) / 10}k` : `Rs. ${n}`);
  const unpaidCount = fin ? fin.billed.unpaidCount + fin.billed.partialCount : 0;
  const liveKpis = kpis.map((k) => {
    if (k.label === 'Total Students' && st) return { ...k, value: String(st.active) };
    if (k.label === 'Total Teachers' && hr) return { ...k, value: String(hr.teachers) };
    if (k.label === 'Monthly Fees Collection' && fin) return { ...k, value: short(fin.collectedThisMonth) };
    if (k.label === 'Monthly Expenses' && exp) return { ...k, value: short(exp.total) };
    return k;
  });
  const liveMini = miniStats.map((m) => {
    if (m.label === "Today's Income" && fin) return { ...m, value: rs(fin.collectedToday) };
    if (m.label === "Today's Expenses" && exp) return { ...m, value: rs(exp.today) };
    if (m.label === "Today's Student" && att) {
      return { ...m, value: String(att.presentTotal), caption: att.marked ? `present of ${att.active} (${att.absent} absent)` : 'attendance not taken yet' };
    }
    return m;
  });
  const liveCollection = collection.map((c) => {
    if (c.name === 'Income' && fin) return { ...c, value: fin.collectedThisMonth };
    if (c.name === 'Expenses' && exp) return { ...c, value: exp.total };
    return c;
  });
  const liveFees = fin ? [{ name: 'Fees', Paid: fin.billed.paidCount, Unpaid: unpaidCount }] : feesSummary;
  const liveStrip = statStrip.map((x) => {
    if (comm && x.label === 'Complaints Open') return { ...x, value: String(comm.complaints.open), alert: comm.complaints.open > 0 };
    if (comm && x.label === 'Complaints Close') return { ...x, value: String(comm.complaints.closed) };
    if (exp && x.label === 'Expenses') return { ...x, value: rs(exp.total) };
    if (!fin) return x;
    if (x.label === 'Income') return { ...x, value: rs(fin.collectedThisMonth) };
    if (x.label === 'Fees Paid') return { ...x, value: String(fin.billed.paidCount) };
    if (x.label === 'Fees Unpaid') return { ...x, value: String(unpaidCount) };
    return x;
  });
  const liveFeeList = dueList
    ? dueList.map((c) => ({ name: c.student.name, cls: classLabel(c), total: rs(c.balance), studentId: c.studentId }))
    : feeList;
  const liveAdmissions = st
    ? [{ name: 'This month', Boys: st.admissionsThisMonth.boys, Girls: st.admissionsThisMonth.girls }]
    : admissions;
  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Dashboard ERP</h1>
          <p className="text-sm muted">{me.schoolName} · {today}</p>
        </div>
        <div className="flex items-center gap-2">
          <a href="/site" target="_blank" rel="noopener" className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-dark">
            <Globe size={16} weight="bold" /> Visit Site
          </a>
          <MoreMenu />
        </div>
      </div>

      {/* Row 1: solid KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {liveKpis.map((k) => <KpiCard key={k.label} {...k} />)}
      </div>

      {/* Row 2: mini stats + sparkline */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {liveMini.map((s) => <MiniStat key={s.label} {...s} />)}
        <div className="card flex items-center justify-between gap-3 p-4">
          <div>
            <p className="text-xs font-medium muted">{sparkStat.label}</p>
            <p className="text-2xl font-black">{sparkStat.value}</p>
          </div>
          <div className="h-12 w-32">
            <ResponsiveContainer>
              <LineChart data={sparkStat.series}>
                <Line type="monotone" dataKey="v" stroke="#2F80ED" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Collection & Expenses" icon="ChartPieSlice">
          <div className="h-56">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={liveCollection} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2}>
                  {liveCollection.map((c) => <Cell key={c.name} fill={c.color} />)}
                </Pie>
                <Tooltip formatter={(v) => `${brand.currency} ${v.toLocaleString()}`} />
                <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Fees Summary" icon="ChartBar">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={liveFees} barGap={12}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#E6EAF2" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip />
                <Legend iconType="circle" />
                <Bar dataKey="Paid" fill="#27AE60" radius={[6, 6, 0, 0]} maxBarSize={48} />
                <Bar dataKey="Unpaid" fill="#E53945" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Admissions" icon="ChartBar">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={liveAdmissions} barGap={12}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#E6EAF2" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip />
                <Legend iconType="circle" />
                <Bar dataKey="Boys" fill="#2F80ED" radius={[6, 6, 0, 0]} maxBarSize={48} />
                <Bar dataKey="Girls" fill="#7B3FE4" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 4: stat strip + School Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="card p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="card-title">Overview</h3>
            <button className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><DotsThreeVertical size={18} /></button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            {liveStrip.map((s) => (
              <div key={s.label}>
                <p className={`text-lg font-black ${s.alert ? 'text-kpi-red' : ''}`}>{s.value}</p>
                <p className="text-[11px] uppercase tracking-wide muted">{s.label}</p>
              </div>
            ))}
          </div>
        </section>
        <Panel title="School Alerts" icon="Warning" action="View All" onAction={() => nav('/erp/communication')} bodyClass="p-2">
          {comm && comm.alerts.length === 0 ? (
            <EmptyState icon="Megaphone" title="No active notices" hint="Post one in Communication" />
          ) : (
            <ul>
              {(comm?.alerts || []).map((a) => (
                <li key={a.id}>
                  <Link to="/erp/communication" className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <span className="h-7 w-7 shrink-0 rounded-md" style={{ background: ALERT_COLOR[a.category] }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{a.title}</p>
                      <p className="text-[11px] muted">{new Date(`${a.publishOn}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {a.audience.roles.join(', ')}</p>
                    </div>
                    {a.publishOn === todayIso() && <Badge tone="green">New</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Row 5: School Fee List */}
      <Panel title="School Fee List" icon="Table" action="View All" onAction={() => nav('/erp/fees_remaining')} bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide muted">
                <th className="px-4 py-2 font-semibold">Student Name</th>
                <th className="px-4 py-2 font-semibold">Class</th>
                <th className="px-4 py-2 font-semibold">Total</th>
                <th className="px-4 py-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {liveFeeList.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-6 text-center muted">No fees due.</td></tr>
              )}
              {liveFeeList.map((r, i) => (
                <tr key={`${r.name}-${i}`} className="border-t border-line dark:border-slate-800">
                  <td className="px-4 py-2.5 font-semibold">{r.name}</td>
                  <td className="px-4 py-2.5">{r.cls}</td>
                  <td className="px-4 py-2.5">{r.total}</td>
                  <td className="px-4 py-2.5 text-right">
                    <Link to={r.studentId ? `/erp/fees_collect?studentId=${r.studentId}` : '/erp/fees_collect'}><Badge>Due</Badge></Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Row 6 (added): Birthdays + Events */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Panel title="Birthdays" icon="Cake" bodyClass="p-2">
          {!comm?.birthdays.length ? (
            <EmptyState icon="CalendarBlank" title="No Birthdays" hint="in the next 7 days" />
          ) : (
            <ul>
              {comm.birthdays.map((b, i) => (
                <li key={i} className="flex items-center gap-3 rounded-lg px-2 py-2">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black text-white ${b.kind === 'staff' ? 'bg-kpi-green' : 'bg-kpi-purple'}`}>{b.name[0]}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{b.name}</p><p className="text-[11px] muted">{b.info} · turning {b.turning}</p></div>
                  <span className={`text-xs font-bold ${b.inDays === 0 ? 'text-kpi-red' : 'muted'}`}>{b.inDays === 0 ? 'Today 🎂' : b.inDays === 1 ? 'Tomorrow' : `in ${b.inDays} days`}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Events Menu" icon="Megaphone" action="View All" onAction={() => nav('/erp/communication')} bodyClass="p-2">
          {!comm?.events.length ? (
            <EmptyState icon="Megaphone" title="No Active Notices" hint="Notify users & staffs" />
          ) : (
            <ul>
              {comm.events.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-lg px-2 py-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-center text-[10px] font-black leading-tight text-brand">
                    {new Date(`${e.eventDate || e.publishOn}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{e.title}</p><p className="truncate text-[11px] capitalize muted">{e.category}</p></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
