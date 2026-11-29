import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CaretDown, CaretRight, MagnifyingGlass, House, SquaresFour, Wallet, Clock, UsersThree, CalendarCheck, Medal, Check } from '@phosphor-icons/react';
import { portalApi } from '../../lib/api';
import { tools } from '../../data/studentApp';
import { usePortal, Avatar, classOf } from './portal';

const TODAY = { present: 'Present', late: 'Late', absent: 'Absent', leave: 'Leave' };
const rs = (n) => `Rs. ${Number(n || 0).toLocaleString('en-PK')}`;

const headerTabs = [
  { to: '/app', label: 'Home', icon: House, active: true },
  { to: '/app/tools', label: 'Tools', icon: SquaresFour },
  { to: '/app/tool/fees', label: 'Fees', icon: Wallet },
  { to: '/app/tool/results', label: 'Results', icon: Medal },
];

/** Home: list-layout design from the video, with the signed-in student's real data. */
export default function Home() {
  const { child, children, user, choose, unread } = usePortal();
  const [h, setH] = useState(null);
  const [picker, setPicker] = useState(false);

  const [due, setDue] = useState([]);
  useEffect(() => {
    if (!child) return;
    setH(null); setDue([]);
    portalApi.home(child.id).then((r) => r.ok && setH(r.data));
    // homework still to do: not marked done and due today or later (or overdue)
    portalApi.tasks(child.id, 'homework').then((r) => r.ok && setDue(r.data.tasks.filter((t) => !t.done && t.checked !== 'done' && t.dueOn).slice(0, 3)));
  }, [child]);

  if (!child) return <p className="p-10 text-center text-sm">No active student is linked to this login. Please contact the school.</p>;
  const isParent = user.role === 'parent';

  return (
    <div>
      <header className="rounded-b-[28px] bg-gradient-to-b from-[#2563EB] to-[#1E4FD6] px-4 pb-16 pt-5 text-white">
        <div className="flex items-center gap-3">
          <Avatar kid={child} size={44} />
          <div className="relative flex-1">
            <button onClick={() => children.length > 1 && setPicker(!picker)} className="flex items-center gap-1 text-xl font-black italic">
              {child.name}{children.length > 1 && <CaretDown size={14} weight="bold" />}
            </button>
            <div className="mt-1 flex gap-1.5">
              <span className="rounded-full bg-brand-gold px-2.5 py-0.5 text-[10px] font-black uppercase italic text-brand-navy">{isParent ? 'Parent' : 'Student'}</span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black uppercase italic text-brand">{classOf(child)}</span>
            </div>
            {picker && (
              <div className="absolute left-0 top-9 z-30 w-60 rounded-xl bg-white p-1 text-slate-800 shadow-xl">
                {children.map((k) => (
                  <button key={k.id} onClick={() => { choose(k.id); setPicker(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-100">
                    <Avatar kid={k} size={30} />
                    <span className="flex-1"><b className="block text-sm">{k.name}</b><span className="text-xs text-slate-500">{classOf(k)}</span></span>
                    {k.id === child.id && <Check size={16} className="text-brand" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Link to="/app/alerts" className="relative grid h-10 w-10 place-items-center rounded-full bg-white/15" aria-label={`Alerts${unread ? ` (${unread} unread)` : ''}`}>
            <Bell size={20} weight="fill" />
            {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-kpi-red px-1 text-[9px] font-bold">{unread}</span>}
          </Link>
        </div>
        <Link to="/app/tools" className="mt-4 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm text-slate-400"><MagnifyingGlass size={16} /> Search for tools</Link>
        <div className="mt-4 grid grid-cols-4">
          {headerTabs.map((t) => (
            <Link key={t.label} to={t.to} className="flex flex-col items-center gap-1">
              <span className={`grid h-11 w-11 place-items-center rounded-full ${t.active ? 'bg-white text-brand' : 'bg-white/15'}`}><t.icon size={20} weight={t.active ? 'fill' : 'regular'} /></span>
              <span className="text-[10px] font-semibold">{t.label}</span>
            </Link>
          ))}
        </div>
      </header>

      <div className="-mt-10 grid grid-cols-3 gap-3 px-4">
        {[
          [Clock, 'Today', h ? (h.today ? TODAY[h.today] : 'Not marked') : '…'],
          [UsersThree, 'Teachers', h ? h.teachers : '…'],
          [Wallet, 'Fees due', h ? rs(h.feesDue) : '…'],
        ].map(([I, label, v]) => (
          <div key={label} className="flex flex-col items-center rounded-2xl bg-white py-3 text-center shadow-card">
            <I size={20} className="text-brand-gold" weight="bold" />
            <p className="mt-1 text-[10px] font-bold uppercase text-slate-500">{label}</p>
            <p className={`text-sm font-black ${label === 'Fees due' && h?.feesDue > 0 ? 'text-kpi-red' : 'text-brand-navy'}`}>{v}</p>
          </div>
        ))}
      </div>

      <div className="space-y-5 px-4 pt-5">
        {h?.latestResult && (
          <Link to="/app/tool/results" className="block rounded-2xl bg-gradient-to-r from-[#1E3A9E] to-[#7E4FE0] p-4 text-white shadow-card">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">Result published</p>
            <p className="mt-1 text-2xl font-black italic">{h.latestResult.name}</p>
            <p className="text-sm text-white/90">Tap to see marks, grade and position</p>
          </Link>
        )}
        {due.length > 0 && (
          <Link to="/app/tool/homework" className="block rounded-2xl bg-white p-4 shadow-card">
            <p className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">Homework to do <CaretRight size={14} /></p>
            {due.map((t) => (
              <p key={t.id} className="mt-2 flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate"><b className="text-brand-navy">{t.subject}:</b> {t.title}</span>
                <span className={`shrink-0 text-xs font-bold ${t.overdue ? 'text-kpi-red' : 'text-slate-500'}`}>
                  {t.overdue ? 'Overdue' : `due ${new Date(`${t.dueOn}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}
                </span>
              </p>
            ))}
          </Link>
        )}
        {h && (
          <Link to="/app/tool/attendance" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#DFF5E6] text-kpi-green"><CalendarCheck size={24} weight="fill" /></span>
            <div className="flex-1">
              <p className="text-xs font-bold uppercase text-slate-500">Attendance this month</p>
              <p className="text-lg font-black text-brand-navy">{h.attendanceThisMonth.percent !== null ? `${h.attendanceThisMonth.percent}%` : 'Not taken yet'}</p>
              {h.attendanceThisMonth.marked > 0 && <p className="text-xs text-slate-500">{h.attendanceThisMonth.present} present · {h.attendanceThisMonth.absent} absent · {h.attendanceThisMonth.leave} leave</p>}
            </div>
            <CaretRight size={16} className="text-slate-400" />
          </Link>
        )}

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-black text-brand-navy">{isParent ? 'Tools' : 'Student Tools'}</h2>
            <Link to="/app/tools" className="flex items-center text-xs font-bold text-brand">See all <CaretRight size={12} weight="bold" /></Link>
          </div>
          <div className="space-y-2">
            {tools.filter((t) => t.live).map((t) => (
              <ListRow key={t.id} color={t.color} icon={t.icon} title={t.label} subtitle="Open" to={`/app/tool/${t.id}`} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function ListRow({ color, icon: I, title, subtitle, to }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card active:scale-[.99]">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: color }}><I size={20} weight="fill" /></span>
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-brand-navy">{title}</p><p className="truncate text-xs text-slate-500">{subtitle}</p></div>
      <CaretRight size={16} className="text-slate-400" />
    </Link>
  );
}
