import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BellSlash, Wrench, UserCircle, SignOut, CaretRight, Info, LockSimple, SpinnerGap, Coffee, Trophy, CaretLeft } from '@phosphor-icons/react';
import { tools } from '../../data/studentApp';
import { brand } from '../../config/brand';
import { portalApi, signOut, changePassword, LEAVE_TYPES, LEAVE_STATUS } from '../../lib/api';
import { usePortal, Avatar, classOf } from './portal';
import { Barcode } from '../../lib/code128';

const rs = (n) => `Rs. ${Number(n || 0).toLocaleString('en-PK')}`;
const fmt = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const monthName = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const Spinner = () => <div className="grid h-40 place-items-center text-brand"><SpinnerGap size={26} className="animate-spin" /></div>;

function ScreenHeader({ title, back = true }) {
  const nav = useNavigate();
  const { child } = usePortal();
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 bg-[#2563EB] px-4 py-4 text-white">
      {back && <button onClick={() => nav(-1)} className="grid h-9 w-9 place-items-center rounded-full bg-white/15" aria-label="Back"><ArrowLeft size={18} weight="bold" /></button>}
      <div className="min-w-0 flex-1"><h1 className="truncate text-lg font-black">{title}</h1>{child && <p className="truncate text-xs text-white/80">{child.name} · {classOf(child)}</p>}</div>
    </header>
  );
}
const Card = ({ children, className = '' }) => <div className={`rounded-2xl bg-white p-4 shadow-card ${className}`}>{children}</div>;
const Empty = ({ text }) => <p className="py-10 text-center text-sm text-slate-500">{text}</p>;

// ---------------- real screens ----------------
function Fees() {
  const { child } = usePortal();
  const [d, setD] = useState(null);
  useEffect(() => { portalApi.fees(child.id).then((r) => setD(r.ok ? r.data : { challans: [], payments: [], totalDue: 0 })); }, [child.id]);
  if (!d) return <Spinner />;
  return (
    <div className="space-y-3 p-4">
      <Card className={d.totalDue > 0 ? 'bg-[#FDE2E4]' : 'bg-[#DFF5E6]'}>
        <p className="text-xs font-bold uppercase text-slate-600">Total due</p>
        <p className={`text-3xl font-black ${d.totalDue > 0 ? 'text-kpi-red' : 'text-kpi-green'}`}>{rs(d.totalDue)}</p>
        {d.totalDue === 0 && <p className="text-sm text-slate-600">All fees are paid. Thank you!</p>}
      </Card>
      {d.challans.length === 0 ? <Empty text="No fee challans yet." /> : d.challans.map((c) => (
        <Card key={c.id}>
          <div className="flex items-start justify-between gap-2">
            <div><p className="font-black text-brand-navy">{monthName(c.month)}</p><p className="text-xs text-slate-500">Challan #{c.challanNo} · due {fmt(c.dueDate)}</p></div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${c.balance === 0 ? 'bg-[#DFF5E6] text-kpi-green' : c.overdue ? 'bg-[#FDE2E4] text-kpi-red' : 'bg-[#FFF3D6] text-[#B7791F]'}`}>
              {c.balance === 0 ? 'Paid' : c.overdue ? 'Overdue' : c.paid > 0 ? 'Partly paid' : 'Unpaid'}
            </span>
          </div>
          <div className="mt-2 space-y-0.5 text-sm">
            {c.items.map((i) => <p key={i.head} className="flex justify-between"><span className="text-slate-500">{i.head}</span><span>{rs(i.amount)}</span></p>)}
            {c.discount > 0 && <p className="flex justify-between"><span className="text-slate-500">Discount</span><span>-{rs(c.discount)}</span></p>}
            {c.paid > 0 && <p className="flex justify-between"><span className="text-slate-500">Paid</span><span>-{rs(c.paid)}</span></p>}
            <p className="flex justify-between border-t border-line pt-1 font-black"><span>Balance</span><span>{rs(c.balance)}</span></p>
          </div>
        </Card>
      ))}
      {d.payments.length > 0 && (
        <Card>
          <p className="mb-2 font-black text-brand-navy">Payments</p>
          {d.payments.map((p) => <p key={p.receiptNo} className="flex justify-between border-t border-line py-1.5 text-sm first:border-0"><span>{fmt(p.paidOn)} · Receipt #{p.receiptNo}</span><b>{rs(p.amount)}</b></p>)}
        </Card>
      )}
    </div>
  );
}

const ATT = { present: ['P', 'bg-kpi-green'], late: ['L', 'bg-kpi-amber'], absent: ['A', 'bg-kpi-red'], leave: ['Lv', 'bg-kpi-blue'] };
function Attendance() {
  const { child } = usePortal();
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); portalApi.attendance(child.id, month).then((r) => setD(r.ok ? r.data : null)); }, [child.id, month]);
  const shift = (n) => { const [y, m] = month.split('-').map(Number); const t = new Date(y, m - 1 + n, 1); setMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`); };
  if (!d) return <Spinner />;
  const vals = Object.values(d.records);
  const c = (k) => vals.filter((v) => v === k).length;
  const first = new Date(`${month}-01T00:00:00`).getDay(); // 0 Sun
  const cells = [...Array((first + 6) % 7).fill(null), ...Array.from({ length: d.days }, (_, i) => i + 1)];
  return (
    <div className="space-y-3 p-4">
      <Card>
        <div className="mb-3 flex items-center justify-between">
          <button onClick={() => shift(-1)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100" aria-label="Previous month"><CaretLeft size={16} /></button>
          <p className="font-black text-brand-navy">{monthName(month)}</p>
          <button onClick={() => shift(1)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100" aria-label="Next month"><CaretRight size={16} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => <p key={x} className="font-bold text-slate-400">{x}</p>)}
          {cells.map((day, i) => {
            const st = day && d.records[day];
            return <div key={i} className={`grid aspect-square place-items-center rounded-lg text-xs font-bold ${st ? `${ATT[st][1]} text-white` : day ? 'bg-slate-50 text-slate-500' : ''}`}>{day ? (st ? ATT[st][0] : day) : ''}</div>;
          })}
        </div>
      </Card>
      <div className="grid grid-cols-4 gap-2 text-center">
        {[['Present', c('present')], ['Late', c('late')], ['Absent', c('absent')], ['Leave', c('leave')]].map(([k, v]) => (
          <Card key={k} className="!p-2"><p className="text-lg font-black text-brand-navy">{v}</p><p className="text-[10px] uppercase text-slate-500">{k}</p></Card>
        ))}
      </div>
    </div>
  );
}

function Timetable() {
  const { child } = usePortal();
  const [d, setD] = useState(null);
  const today = new Date().getDay() || 1;
  const [day, setDay] = useState(Math.min(today, 6));
  useEffect(() => { portalApi.timetable(child.id).then((r) => setD(r.ok ? r.data : null)); }, [child.id]);
  if (!d) return <Spinner />;
  if (!d.className || d.periods.length === 0) return <Empty text="The timetable hasn't been set up yet." />;
  return (
    <div className="space-y-3 p-4">
      <div className="grid grid-cols-6 gap-1">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x, i) => (
          <button key={x} onClick={() => setDay(i + 1)} className={`rounded-xl py-2 text-xs font-bold ${day === i + 1 ? 'bg-brand text-white' : 'bg-white text-slate-600 shadow-card'}`}>{x}</button>
        ))}
      </div>
      {d.periods.map((p) => {
        if (p.isBreak) return <Card key={p.idx} className="flex items-center gap-3 !bg-slate-100 !py-2 text-sm text-slate-500"><Coffee size={18} />{p.label} · {p.start}–{p.end}</Card>;
        const e = d.entries.find((x) => x.day === day && x.periodIdx === p.idx);
        return (
          <Card key={p.idx} className="flex items-center gap-3">
            <div className="w-16 shrink-0 text-xs text-slate-500"><b className="block text-brand-navy">{p.start}</b>{p.end}</div>
            <div className="min-w-0 flex-1">{e ? <><p className="truncate font-bold text-brand-navy">{e.subject}</p><p className="truncate text-xs text-slate-500">{e.teacher || '—'}</p></> : <p className="text-sm text-slate-400">Free period</p>}</div>
            <span className="text-[10px] font-bold uppercase text-slate-400">{p.label}</span>
          </Card>
        );
      })}
    </div>
  );
}

function Teachers() {
  const { child } = usePortal();
  const [d, setD] = useState(null);
  useEffect(() => { portalApi.teachers(child.id).then((r) => setD(r.ok ? r.data : null)); }, [child.id]);
  if (!d) return <Spinner />;
  if (!d.classTeacher && !d.subjects?.length) return <Empty text="Teachers haven't been assigned yet." />;
  return (
    <div className="space-y-2 p-4">
      {d.classTeacher && <Card className="!bg-brand text-white"><p className="text-[10px] font-bold uppercase text-white/80">Class teacher</p><p className="text-lg font-black">{d.classTeacher}</p></Card>}
      {d.subjects.map((s) => <Card key={s.subject} className="flex justify-between"><span className="font-bold text-brand-navy">{s.subject}</span><span className="text-sm text-slate-500">{s.teacher || '—'}</span></Card>)}
    </div>
  );
}

function Results() {
  const { child } = usePortal();
  const [d, setD] = useState(null);
  useEffect(() => { portalApi.results(child.id).then((r) => setD(r.ok ? r.data : [])); }, [child.id]);
  if (!d) return <Spinner />;
  if (!d.length) return <Empty text="No results published yet." />;
  return (
    <div className="space-y-3 p-4">
      {d.map((x) => (
        <Card key={x.examId}>
          <div className="flex items-start justify-between gap-2">
            <div><p className="font-black text-brand-navy">{x.exam}</p><p className="text-xs text-slate-500">{x.className}</p></div>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${x.result === 'pass' ? 'bg-[#DFF5E6] text-kpi-green' : x.result === 'fail' ? 'bg-[#FDE2E4] text-kpi-red' : 'bg-[#FFF3D6] text-[#B7791F]'}`}>
              {x.result === 'incomplete' ? 'Pending' : x.result}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 p-2"><p className="text-lg font-black">{x.percentage}%</p><p className="text-[10px] uppercase text-slate-500">{x.obtained}/{x.total}</p></div>
            <div className="rounded-xl bg-slate-50 p-2"><p className="text-lg font-black">{x.grade || '—'}</p><p className="text-[10px] uppercase text-slate-500">Grade</p></div>
            <div className="rounded-xl bg-slate-50 p-2"><p className="flex items-center justify-center gap-1 text-lg font-black">{x.position && x.position <= 3 && <Trophy size={16} weight="fill" className="text-brand-gold" />}{x.position ?? '—'}</p><p className="text-[10px] uppercase text-slate-500">of {x.classSize}</p></div>
          </div>
          <div className="mt-3 space-y-1 text-sm">
            {x.subjects.map((s) => (
              <p key={s.paperId} className="flex justify-between border-t border-line pt-1">
                <span>{s.subject}</span>
                <span className={s.status === 'fail' ? 'font-bold text-kpi-red' : ''}>{s.absent ? 'Absent' : s.obtained ?? '—'}/{s.total} {s.grade && <b className="ml-1">{s.grade}</b>}</span>
              </p>
            ))}
          </div>
          {x.remark && <p className="mt-2 text-xs text-slate-500">Remarks: <b>{x.remark}</b></p>}
        </Card>
      ))}
    </div>
  );
}

function Profile() {
  const { child } = usePortal();
  const rows = [['Admission No', child.admissionNo], ['Roll No', child.rollNo], ['Class', classOf(child)], ["Father's Name", child.fatherName], ['Gender', child.gender === 'female' ? 'Female' : 'Male']];
  return (
    <div className="space-y-3 p-4">
      <Card className="flex flex-col items-center text-center"><Avatar kid={child} size={88} /><p className="mt-2 text-xl font-black text-brand-navy">{child.name}</p><p className="text-sm text-slate-500">{classOf(child)}</p></Card>
      <Card>{rows.map(([k, v]) => <p key={k} className="flex justify-between border-t border-line py-2 text-sm first:border-0"><span className="text-slate-500">{k}</span><b>{v || '—'}</b></p>)}</Card>
      <p className="text-center text-xs text-slate-400">To correct any details, please contact the school office.</p>
    </div>
  );
}

const GoToAlerts = () => <Navigate to="/app/alerts" replace />;

const CHECKED = { done: ['Checked: done', 'bg-[#DFF5E6] text-kpi-green'], incomplete: ['Checked: incomplete', 'bg-[#FFF3D6] text-[#B7791F]'], not_done: ['Checked: not done', 'bg-[#FDE2E4] text-kpi-red'] };

/** Homework / Classwork / Assignments for the selected student. Students can tick "done". */
function Tasks({ type }) {
  const { child, user } = usePortal();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => { setList(null); portalApi.tasks(child.id, type).then((r) => setList(r.ok ? r.data.tasks : [])); }, [child.id, type]);
  async function toggle(t) {
    setBusy(t.id);
    const r = await portalApi.markDone(child.id, t.id, !t.done);
    setBusy(null);
    if (r.ok) setList((x) => x.map((y) => (y.id === t.id ? { ...y, done: r.data.done, overdue: y.overdue && !r.data.done } : y)));
  }
  if (!list) return <Spinner />;
  if (!list.length) return <Empty text={`No ${type === 'classwork' ? 'classwork' : type === 'assignment' ? 'assignments' : 'homework'} in the last 60 days.`} />;
  const isStudent = user.role === 'student';
  return (
    <div className="space-y-3 p-4">
      {list.map((t) => (
        <Card key={t.id} className={t.overdue ? 'ring-2 ring-kpi-red/30' : ''}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase text-brand">{t.subject}</p>
              <p className="font-black text-brand-navy">{t.title}</p>
              <p className="text-xs text-slate-500">{fmt(t.assignedOn)}{t.dueOn ? ` · due ${fmt(t.dueOn)}` : ''}{t.by ? ` · ${t.by}` : ''}</p>
            </div>
            {t.overdue && <span className="rounded-full bg-[#FDE2E4] px-2 py-0.5 text-[10px] font-bold uppercase text-kpi-red">Overdue</span>}
          </div>
          {t.details && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{t.details}</p>}
          {t.linkUrl && <a href={t.linkUrl} target="_blank" rel="noreferrer noopener" className="mt-2 inline-block text-sm font-bold text-brand">Open link ↗</a>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {t.checked && <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${CHECKED[t.checked][1]}`}>{CHECKED[t.checked][0]}</span>}
            {t.remark && <span className="text-xs text-slate-500">“{t.remark}”</span>}
            {type !== 'classwork' && (isStudent ? (
              <button onClick={() => toggle(t)} disabled={busy === t.id} className={`ml-auto rounded-xl px-3 py-1.5 text-xs font-bold ${t.done ? 'bg-kpi-green text-white' : 'bg-slate-100 text-slate-700'}`}>
                {t.done ? '✓ Done' : 'Mark as done'}
              </button>
            ) : (
              <span className={`ml-auto text-xs font-bold ${t.done ? 'text-kpi-green' : 'text-slate-400'}`}>{t.done ? '✓ Marked done by student' : 'Not marked done'}</span>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
const HomeworkScreen = () => <Tasks type="homework" />;
const ClassworkScreen = () => <Tasks type="classwork" />;
const AssignmentsScreen = () => <Tasks type="assignment" />;
// (Function declarations below are hoisted, so they can be listed here.)
const SCREENS = { fees: Fees, attendance: Attendance, timetable: Timetable, teachers: Teachers, results: Results, profile: Profile,
  complaints: Complaints, leaves: Leaves, messages: MessagesScreen, resources: ResourcesScreen, idcard: IdCardScreen, quizzes: QuizzesScreen, alerts: GoToAlerts, homework: HomeworkScreen, classwork: ClassworkScreen, assignments: AssignmentsScreen };

export function ToolScreen() {
  const { toolId } = useParams();
  const t = tools.find((x) => x.id === toolId);
  if (!t) return <ScreenHeader title="Not found" />;
  const Screen = SCREENS[toolId];
  return (
    <div>
      <ScreenHeader title={t.label} />
      {Screen ? <Screen /> : (
        <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <span className="grid h-20 w-20 place-items-center rounded-[22px] text-white" style={{ background: t.color }}><t.icon size={40} weight="fill" /></span>
          <p className="font-black text-brand-navy">{t.label}</p>
          <p className="text-sm text-slate-500"><Wrench size={14} className="mr-1 inline" />Coming soon.</p>
        </div>
      )}
    </div>
  );
}

const CAT = { notice: ['Notice', '#2563EB'], event: ['Event', '#4F5BD5'], holiday: ['Holiday', '#27AE60'], exam: ['Exam', '#B7791F'], fee: ['Fee', '#E53945'] };

/** Alerts: school notices for this student/parent. Opening one marks it as read. */
export function Alerts() {
  const { refreshNotices } = usePortal();
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { portalApi.notices().then((r) => setD(r.ok ? r.data.notices : [])); }, []);
  async function toggle(n) {
    setOpen(open === n.id ? null : n.id);
    if (!n.read) {
      await portalApi.readNotice(n.id);
      setD((x) => x.map((y) => (y.id === n.id ? { ...y, read: true } : y)));
      refreshNotices();
    }
  }
  return (
    <div>
      <ScreenHeader title="Alerts" back={false} />
      {!d ? <Spinner /> : d.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-20 text-center"><BellSlash size={44} className="text-slate-400" /><p className="font-bold text-brand-navy">No new alerts</p><p className="text-sm text-slate-500">School notices will appear here.</p></div>
      ) : (
        <div className="space-y-2 p-4">
          {d.map((n) => (
            <button key={n.id} onClick={() => toggle(n)} className={`block w-full rounded-2xl bg-white p-4 text-left shadow-card ${n.read ? '' : 'ring-2 ring-brand/30'}`}>
              <div className="flex items-start gap-2">
                {!n.read && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-kpi-red" aria-label="Unread" />}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <b className="text-brand-navy">{n.title}</b>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white" style={{ background: CAT[n.category][1] }}>{CAT[n.category][0]}</span>
                  </p>
                  <p className="text-xs text-slate-500">{fmt(n.publishOn)}{n.eventDate ? ` · on ${fmt(n.eventDate)}` : ''}</p>
                  <p className={`mt-2 whitespace-pre-line text-sm text-slate-700 ${open === n.id ? '' : 'line-clamp-2'}`}>{n.body}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const C_STATUS = { open: ['Open', 'bg-[#FDE2E4] text-kpi-red'], in_progress: ['In progress', 'bg-[#FFF3D6] text-[#B7791F]'], closed: ['Resolved', 'bg-[#DFF5E6] text-kpi-green'] };
const C_CATS = { academic: 'Academic', fees: 'Fees', transport: 'Transport', behaviour: 'Behaviour', facilities: 'Facilities', other: 'Other' };

function Complaints() {
  const { child } = usePortal();
  const [list, setList] = useState(null);
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const load = () => portalApi.complaints(child.id).then((r) => setList(r.ok ? r.data : []));
  useEffect(() => { setList(null); load(); }, [child.id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(e) {
    e.preventDefault();
    setError('');
    const r = await portalApi.addComplaint(child.id, f);
    if (!r.ok) return setError(r.data.error);
    setF(null); load();
  }
  const field = 'w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-brand';
  return (
    <div className="space-y-3 p-4">
      {!f ? (
        <button onClick={() => setF({ category: 'other', subject: '', message: '' })} className="w-full rounded-2xl bg-brand py-3 text-sm font-bold text-white shadow-card">+ New complaint</button>
      ) : (
        <form onSubmit={submit} className="space-y-2 rounded-2xl bg-white p-4 shadow-card">
          <p className="font-bold text-brand-navy">New complaint about {child.name}</p>
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={field} aria-label="Category">
            {Object.entries(C_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Subject" className={field} />
          <textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Describe the problem" className={field} />
          {error && <p className="text-xs font-semibold text-kpi-red">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setF(null)} className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold">Cancel</button>
            <button className="flex-1 rounded-xl bg-brand py-2.5 text-sm font-bold text-white">Send</button>
          </div>
        </form>
      )}
      {!list ? <Spinner /> : list.length === 0 ? <Empty text="No complaints. We hope it stays that way!" /> : list.map((c) => (
        <Card key={c.id}>
          <div className="flex items-start justify-between gap-2">
            <div><p className="font-bold text-brand-navy">{c.subject}</p><p className="text-xs text-slate-500">{C_CATS[c.category]} · {fmt(c.createdAt.slice(0, 10))}</p></div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${C_STATUS[c.status][1]}`}>{C_STATUS[c.status][0]}</span>
          </div>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{c.message}</p>
          {c.response && <p className="mt-2 rounded-xl bg-[#E8F0FE] p-3 text-sm"><b className="block text-xs uppercase text-brand">School reply</b>{c.response}</p>}
        </Card>
      ))}
    </div>
  );
}

const QSTATE = { upcoming: ['Upcoming', '#B7791F', '#FFF3D6'], open: ['Open now', '#27AE60', '#DFF5E6'], closed: ['Closed', '#4F5BD5', '#E3E6FD'] };
const qWhen = (s) => new Date(s.replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Live Quizzes: list → intro → player (with timer) → result. */
function QuizzesScreen() {
  const { child, user } = usePortal();
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => portalApi.quizzes(child.id).then((r) => setList(r.ok ? r.data : []));
  useEffect(() => { setList(null); setOpen(null); load(); }, [child.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (open) return <QuizPlayer sid={child.id} id={open} isStudent={user.role === 'student'} onBack={() => { setOpen(null); load(); }} />;
  if (!list) return <Spinner />;
  return (
    <div className="space-y-3 p-4">
      {list.length === 0 ? <Empty text="No quizzes yet." /> : list.map((q) => {
        const [lbl, fg, bg] = q.attempt?.submitted ? ['Done', '#27AE60', '#DFF5E6'] : QSTATE[q.state] || QSTATE.closed;
        return (
          <button key={q.id} onClick={() => setOpen(q.id)} className="block w-full rounded-2xl bg-white p-4 text-left shadow-card">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-bold text-brand-navy">{q.title}</p><p className="text-xs text-slate-500">{q.subject} · {q.questions} questions{q.timeLimit ? ` · ${q.timeLimit} min` : ''}</p></div>
              <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" style={{ color: fg, background: bg }}>{lbl}</span>
            </div>
            <p className="mt-2 text-xs text-slate-600">
              {q.attempt?.submitted ? <>Score <b>{q.attempt.score}/{q.attempt.total}</b></> : q.state === 'upcoming' ? `Opens ${qWhen(q.opensAt)}` : q.state === 'open' ? `Closes ${qWhen(q.closesAt)}` : `Closed ${qWhen(q.closesAt)}`}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function QuizPlayer({ sid, id, isStudent, onBack }) {
  const [d, setD] = useState(null);
  const [answers, setAnswers] = useState({});
  const [left, setLeft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const show = (r) => { if (!r.ok) return setError(r.data.error); setD(r.data); if (r.data.mode === 'taking') setAnswers(r.data.answers || {}); };
  useEffect(() => { portalApi.quiz(sid, id).then(show); }, [sid, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown from the server's deadline (corrected for the phone's clock being off).
  useEffect(() => {
    if (d?.mode !== 'taking') return undefined;
    const skew = Date.parse(d.serverNow) - Date.now();
    const tick = () => {
      const ms = Date.parse(d.deadline) - (Date.now() + skew);
      setLeft(Math.max(0, Math.round(ms / 1000)));
      if (ms <= 0) submit(true);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [d?.mode, d?.deadline]); // eslint-disable-line react-hooks/exhaustive-deps

  async function choose(qid, k) {
    const next = { ...answers, [qid]: k };
    setAnswers(next);
    const r = await portalApi.quizAnswers(sid, id, { [qid]: k }); // saved straight away, so a dropped connection loses nothing
    if (!r.ok) setError(r.data.error);
  }
  async function submit(auto = false) {
    if (busy) return;
    if (!auto && d.questions.some((q) => answers[q.id] === undefined) && !window.confirm('Some questions are not answered. Submit anyway?')) return;
    setBusy(true);
    const r = await portalApi.quizSubmit(sid, id, answers);
    setBusy(false);
    show(r);
  }
  const back = <button onClick={onBack} className="mb-2 flex items-center gap-1 text-sm font-bold text-brand"><CaretLeft size={14} /> All quizzes</button>;
  if (!d) return <div className="p-4">{back}{error ? <Empty text={error} /> : <Spinner />}</div>;

  if (d.mode === 'intro') {
    const q = d.quiz;
    return (
      <div className="p-4">{back}
        <Card>
          <p className="text-lg font-black text-brand-navy">{q.title}</p>
          <p className="text-xs text-slate-500">{q.subject} · {q.questions} questions · {q.totalMarks} marks</p>
          {q.instructions && <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{q.instructions}</p>}
          <ul className="mt-3 space-y-1 text-sm text-slate-600">
            <li>Opens {qWhen(q.opensAt)}, closes {qWhen(q.closesAt)}</li>
            <li>{q.timeLimit ? `You have ${q.timeLimit} minutes once you start (the timer keeps running if you leave).` : 'No time limit: finish before it closes.'}</li>
            <li>Answers are saved as you choose them.</li>
          </ul>
          {error && <p className="mt-2 text-xs font-semibold text-kpi-red">{error}</p>}
          {d.canStart ? <button onClick={async () => show(await portalApi.quizStart(sid, id))} className="mt-4 w-full rounded-xl bg-brand py-3 text-sm font-bold text-white">Start quiz</button>
            : <p className="mt-4 rounded-xl bg-slate-100 p-3 text-center text-sm font-semibold text-slate-600">{!isStudent ? 'Only the student can take the quiz. Results show here once it is done.' : q.state === 'upcoming' ? `Opens ${qWhen(q.opensAt)}` : 'This quiz is closed.'}</p>}
        </Card>
      </div>
    );
  }

  if (d.mode === 'taking') {
    const done = d.questions.filter((q) => answers[q.id] !== undefined).length;
    const mm = left !== null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';
    return (
      <div className="p-4 pb-28">
        <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between bg-[#F3F5FA] px-4 py-2">
          <p className="text-sm font-bold text-brand-navy">{done}/{d.questions.length} answered</p>
          <p className={`rounded-full px-3 py-1 font-mono text-sm font-black ${left !== null && left < 60 ? 'bg-kpi-red text-white' : 'bg-white text-brand-navy shadow-card'}`}>⏱ {mm}</p>
        </div>
        <div className="space-y-3">
          {d.questions.map((q, i) => (
            <Card key={q.id}>
              <p className="mb-3 font-bold text-brand-navy">{i + 1}. {q.text} <span className="text-xs font-normal text-slate-500">({q.marks} mark{q.marks > 1 ? 's' : ''})</span></p>
              <div className="space-y-2">
                {q.options.map((o, k) => (
                  <button key={k} onClick={() => choose(q.id, k)} className={`flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left text-sm font-semibold ${answers[q.id] === k ? 'border-brand bg-brand/10 text-brand' : 'border-line text-slate-700'}`}>
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-black ${answers[q.id] === k ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}>{String.fromCharCode(65 + k)}</span>{o}
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
        {error && <p className="mt-2 text-xs font-semibold text-kpi-red">{error}</p>}
        <div className="fixed bottom-[72px] left-1/2 w-full max-w-[430px] -translate-x-1/2 border-t border-line bg-white p-3">
          <button disabled={busy} onClick={() => submit(false)} className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Submitting…' : 'Submit quiz'}</button>
        </div>
      </div>
    );
  }

  // result
  const pct = d.total ? Math.round((d.score / d.total) * 100) : 0;
  return (
    <div className="space-y-3 p-4">{back}
      <Card className="text-center">
        <p className="text-sm text-slate-500">{d.quiz.title}</p>
        <p className="mt-1 text-4xl font-black text-brand-navy">{d.score}/{d.total}</p>
        <p className={`text-sm font-bold ${pct >= 50 ? 'text-kpi-green' : 'text-kpi-red'}`}>{pct}%</p>
      </Card>
      {!d.answersShown && <p className="rounded-xl bg-white p-3 text-center text-xs text-slate-500 shadow-card">{d.answersNote}{d.quiz.showAnswers === 'after_close' ? ` (${qWhen(d.quiz.closesAt)})` : ''}</p>}
      {d.answersShown && d.questions.map((q, i) => (
        <Card key={q.id}>
          <p className="mb-2 font-bold text-brand-navy">{i + 1}. {q.text}</p>
          {q.options.map((o, k) => {
            const isRight = k === q.correct; const chosen = k === q.chosen;
            return <p key={k} className={`mb-1 rounded-lg px-3 py-1.5 text-sm ${isRight ? 'bg-[#DFF5E6] font-bold text-kpi-green' : chosen ? 'bg-[#FDE2E4] text-kpi-red line-through' : 'text-slate-600'}`}>{o}{isRight ? ' ✓' : ''}{chosen && !isRight ? ' (your answer)' : ''}</p>;
          })}
          {q.chosen === null && <p className="text-xs text-slate-500">Not answered</p>}
        </Card>
      ))}
    </div>
  );
}

const resSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const RES_ICON = { pdf: ['PDF', '#E53945'], jpg: ['IMG', '#2F7FEA'], png: ['IMG', '#2F7FEA'], youtube: ['▶', '#FF0000'], drive: ['DRIVE', '#27AE60'], web: ['LINK', '#4F5BD5'] };

/** Resources: study material the teachers shared with this class. */
function ResourcesScreen() {
  const { child } = usePortal();
  const [list, setList] = useState(null);
  const [subject, setSubject] = useState('');
  useEffect(() => { setList(null); portalApi.resources(child.id).then((r) => setList(r.ok ? r.data : [])); }, [child.id]);
  if (!list) return <Spinner />;
  const subjects = [...new Set(list.map((x) => x.subject))];
  const shown = list.filter((x) => !subject || x.subject === subject);
  return (
    <div className="space-y-3 p-4">
      {subjects.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['', ...subjects].map((s) => (
            <button key={s || 'all'} onClick={() => setSubject(s)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${subject === s ? 'bg-brand text-white' : 'bg-white text-brand-navy shadow-card'}`}>{s || 'All'}</button>
          ))}
        </div>
      )}
      {shown.length === 0 ? <Empty text="No study material shared yet." /> : shown.map((x) => {
        const [tag, color] = RES_ICON[x.kind === 'file' ? x.type : x.linkType] || RES_ICON.web;
        const href = x.kind === 'link' ? x.url : `/api/portal/${child.id}/resources/${x.id}/file`;
        return (
          <a key={x.id} href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[10px] font-black text-white" style={{ background: color }}>{tag}</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-brand-navy">{x.title}</p>
              <p className="truncate text-xs text-slate-500">{x.subject}{x.topic ? ` · ${x.topic}` : ''} · {fmt(x.createdAt.slice(0, 10))}{x.size ? ` · ${resSize(x.size)}` : ''}</p>
              {x.description && <p className="mt-1 text-xs text-slate-600">{x.description}</p>}
            </div>
            <CaretRight size={16} className="shrink-0 text-slate-400" />
          </a>
        );
      })}
    </div>
  );
}

/** ID Card: digital copy of the school identity card, with the attendance barcode. */
function IdCardScreen() {
  const { child } = usePortal();
  const [d, setD] = useState(null);
  useEffect(() => { setD(null); portalApi.idcard(child.id).then((r) => r.ok && setD(r.data)); }, [child.id]);
  if (!d) return <Spinner />;
  return (
    <div className="p-4">
      <div className="mx-auto max-w-[300px] overflow-hidden rounded-3xl bg-white shadow-card">
        <div className="bg-brand px-4 pb-10 pt-4 text-center text-white">
          <p className="text-sm font-black uppercase">{d.school.name}</p>
          <p className="text-[11px] opacity-90">{[d.school.city, d.school.phone].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="-mt-8 flex justify-center"><Avatar kid={d} size={88} /></div>
        <div className="px-5 pb-5 pt-2 text-center">
          <p className="text-lg font-black text-brand-navy">{d.name}</p>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Student</p>
          <dl className="mt-3 space-y-1 text-left text-sm">
            {[['Father', d.fatherName], ['Class', classOf(d)], ['Adm No', d.admissionNo], ['Roll No', d.rollNo], ['DOB', fmt(d.dob)], ['Blood', d.bloodGroup], ['Guardian', d.guardianPhone]]
              .filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-20 shrink-0 text-slate-500">{k}</dt><dd className="font-semibold text-slate-800">{v}</dd></div>)}
          </dl>
          <div className="mt-4"><Barcode value={d.admissionNo} height={30} className="h-12 w-full" /><p className="font-mono text-xs tracking-widest">{d.admissionNo}</p></div>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-slate-500">Show this at the gate if the printed card is forgotten: the barcode marks attendance.</p>
    </div>
  );
}

const msgTime = (ts) => {
  const d = new Date(`${ts.replace(' ', 'T')}Z`);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

/** Messages: conversations with the child's teachers or the school office. */
function MessagesScreen() {
  const { child, refreshMessages } = usePortal();
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [f, setF] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [error, setError] = useState('');
  const load = () => portalApi.threads(child.id).then((r) => setList(r.ok ? r.data : []));
  useEffect(() => {
    setList(null); setOpen(null); setF(null); load();
    portalApi.msgContacts(child.id).then((r) => r.ok && setContacts(r.data));
  }, [child.id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function start(e) {
    e.preventDefault();
    setError('');
    const r = await portalApi.startThread(child.id, f);
    if (!r.ok) return setError(r.data.error);
    setF(null); await load(); setOpen(r.data.id);
  }
  const field = 'w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-brand';
  if (open) return <Chat sid={child.id} id={open} onBack={() => { setOpen(null); load(); refreshMessages(); }} onRead={refreshMessages} />;
  return (
    <div className="space-y-3 p-4">
      {!f ? (
        <button onClick={() => setF({ to: 'office', subject: '', body: '' })} className="w-full rounded-2xl bg-brand py-3 text-sm font-bold text-white shadow-card">+ New message</button>
      ) : (
        <form onSubmit={start} className="space-y-2 rounded-2xl bg-white p-4 shadow-card">
          <p className="font-bold text-brand-navy">Message about {child.name}</p>
          <select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className={field} aria-label="To">
            {contacts.map((c) => <option key={c.to} value={c.to}>{c.name}{c.role ? ` — ${c.role}` : ''}</option>)}
          </select>
          <input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Subject" className={field} />
          <textarea rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Message" className={field} />
          {error && <p className="text-xs font-semibold text-kpi-red">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setF(null)} className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold">Cancel</button>
            <button disabled={!f.subject.trim() || !f.body.trim()} className="flex-1 rounded-xl bg-brand py-2.5 text-sm font-bold text-white disabled:opacity-50">Send</button>
          </div>
        </form>
      )}
      {!list ? <Spinner /> : list.length === 0 ? <Empty text="No messages yet. Write to a teacher or the school office." /> : list.map((t) => (
        <button key={t.id} onClick={() => setOpen(t.id)} className="block w-full rounded-2xl bg-white p-4 text-left shadow-card">
          <div className="flex items-center justify-between gap-2">
            <p className={`truncate text-brand-navy ${t.unread ? 'font-black' : 'font-bold'}`}>{t.with}</p>
            <span className="shrink-0 text-[10px] text-slate-500">{msgTime(t.lastAt)}</span>
          </div>
          <p className="truncate text-xs font-semibold text-slate-700">{t.subject}</p>
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs text-slate-500">{t.lastMessage}</p>
            {t.unread > 0 && <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-kpi-red px-1 text-[10px] font-bold text-white">{t.unread}</span>}
          </div>
        </button>
      ))}
    </div>
  );
}

function Chat({ sid, id, onBack, onRead }) {
  const [d, setD] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const load = () => portalApi.thread(sid, id).then((r) => { if (r.ok) { setD(r.data); onRead(); } else setError(r.data.error); });
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [sid, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo(0, document.body.scrollHeight); }, [d?.messages.length]);
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const r = await portalApi.reply(sid, id, text);
    if (!r.ok) return setError(r.data.error);
    setText(''); setError('');
    setD((x) => ({ ...x, messages: r.data.messages }));
  }
  return (
    <div className="p-4">
      <button onClick={onBack} className="mb-2 flex items-center gap-1 text-sm font-bold text-brand"><CaretLeft size={14} /> All messages</button>
      {!d ? (error ? <Empty text={error} /> : <Spinner />) : (
        <>
          <div className="mb-3 rounded-2xl bg-white p-3 shadow-card"><p className="font-bold text-brand-navy">{d.thread.subject}</p><p className="text-xs text-slate-500">with {d.thread.with}</p></div>
          <div className="space-y-2 pb-24">
            {d.messages.map((m) => (
              <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-card ${m.mine ? 'rounded-br-sm bg-brand text-white' : 'rounded-bl-sm bg-white text-slate-800'}`}>
                  <p className={`text-[10px] font-bold ${m.mine ? 'text-white/80' : 'text-slate-500'}`}>{m.mine ? 'You' : m.sender} · {msgTime(m.at)}</p>
                  <p className="whitespace-pre-line">{m.body}</p>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={send} className="fixed bottom-[72px] left-1/2 flex w-full max-w-[430px] -translate-x-1/2 gap-2 border-t border-line bg-white p-3">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message" className="flex-1 rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-brand" />
            <button disabled={!text.trim()} className="rounded-xl bg-brand px-4 text-sm font-bold text-white disabled:opacity-50">Send</button>
          </form>
          {error && <p className="text-xs font-semibold text-kpi-red">{error}</p>}
        </>
      )}
    </div>
  );
}

const pad2 = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

/** Leaves: apply for leave and see whether the school approved it. */
function Leaves() {
  const { child } = usePortal();
  const [list, setList] = useState(null);
  const [f, setF] = useState(null);
  const [error, setError] = useState('');
  const load = () => portalApi.leaves(child.id).then((r) => setList(r.ok ? r.data : []));
  useEffect(() => { setList(null); setF(null); load(); }, [child.id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(e) {
    e.preventDefault();
    setError('');
    const r = await portalApi.applyLeave(child.id, f);
    if (!r.ok) return setError(r.data.error);
    setF(null); load();
  }
  async function withdraw(l) {
    if (!window.confirm('Withdraw this leave request?')) return;
    const r = await portalApi.cancelLeave(child.id, l.id);
    if (!r.ok) return window.alert(r.data.error);
    load();
  }
  const field = 'w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-brand';
  const today = todayStr();
  return (
    <div className="space-y-3 p-4">
      {!f ? (
        <button onClick={() => setF({ fromDate: today, toDate: today, type: 'sick', reason: '' })} className="w-full rounded-2xl bg-brand py-3 text-sm font-bold text-white shadow-card">+ Apply for leave</button>
      ) : (
        <form onSubmit={submit} className="space-y-2 rounded-2xl bg-white p-4 shadow-card">
          <p className="font-bold text-brand-navy">Leave for {child.name}</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-bold text-slate-500">From<input type="date" value={f.fromDate} onChange={(e) => setF({ ...f, fromDate: e.target.value, toDate: f.toDate < e.target.value ? e.target.value : f.toDate })} className={`${field} mt-1`} /></label>
            <label className="text-xs font-bold text-slate-500">To<input type="date" value={f.toDate} min={f.fromDate} onChange={(e) => setF({ ...f, toDate: e.target.value })} className={`${field} mt-1`} /></label>
          </div>
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={field} aria-label="Type of leave">
            {Object.entries(LEAVE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <textarea rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Reason, e.g. fever, doctor advised 2 days rest" className={field} />
          {error && <p className="text-xs font-semibold text-kpi-red">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setF(null)} className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold">Cancel</button>
            <button className="flex-1 rounded-xl bg-brand py-2.5 text-sm font-bold text-white">Send request</button>
          </div>
        </form>
      )}
      {!list ? <Spinner /> : list.length === 0 ? <Empty text="No leave requests yet." /> : list.map((l) => (
        <Card key={l.id}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-brand-navy">{l.fromDate === l.toDate ? fmt(l.fromDate) : `${fmt(l.fromDate)} – ${fmt(l.toDate)}`}</p>
              <p className="text-xs text-slate-500">{LEAVE_TYPES[l.type]} · {l.days} day{l.days > 1 ? 's' : ''}{l.appliedBy ? ` · by ${l.appliedBy}` : ''}</p>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${LEAVE_STATUS[l.status][1]}`}>{LEAVE_STATUS[l.status][0]}</span>
          </div>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{l.reason}</p>
          {l.reviewNote && <p className="mt-2 rounded-xl bg-[#E8F0FE] p-3 text-sm"><b className="block text-xs uppercase text-brand">School note</b>{l.reviewNote}</p>}
          {(l.status === 'pending' || (l.status === 'approved' && l.fromDate > today)) && (
            <button onClick={() => withdraw(l)} className="mt-2 text-xs font-bold text-kpi-red">Withdraw request</button>
          )}
        </Card>
      ))}
    </div>
  );
}

function ChangePassword() {
  const [f, setF] = useState({ current: '', next: '' });
  const [msg, setMsg] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (f.next.length < 8) return setMsg({ ok: false, text: 'New password must be at least 8 characters.' });
    const r = await changePassword(f.current, f.next);
    setMsg(r.ok ? { ok: true, text: 'Password changed.' } : { ok: false, text: r.data.error });
    if (r.ok) setF({ current: '', next: '' });
  }
  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl bg-white p-4 shadow-card">
      <p className="flex items-center gap-2 font-bold text-brand-navy"><LockSimple size={18} /> Change password</p>
      <input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} placeholder="Current password" autoComplete="current-password" className="w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-brand" />
      <input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} placeholder="New password (8+ characters)" autoComplete="new-password" className="w-full rounded-xl border border-line px-3 py-2.5 text-sm outline-none focus:border-brand" />
      {msg && <p className={`text-xs font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      <button className="w-full rounded-xl bg-brand py-2.5 text-sm font-bold text-white">Change password</button>
    </form>
  );
}

export function Settings() {
  const nav = useNavigate();
  const { user, schoolName } = usePortal();
  return (
    <div>
      <ScreenHeader title="Settings" back={false} />
      <div className="space-y-2 p-4">
        <div className="rounded-2xl bg-white p-4 shadow-card text-sm"><p className="font-bold text-brand-navy">{user.name}</p><p className="capitalize text-slate-500">{user.role} · {schoolName}</p></div>
        <Link to="/app/tool/profile" className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card"><UserCircle size={22} className="text-brand" /><span className="flex-1 font-semibold text-brand-navy">Profile</span><CaretRight size={16} className="text-slate-400" /></Link>
        <ChangePassword />
        <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card"><Info size={22} className="text-brand" /><span className="flex-1 font-semibold text-brand-navy">About {schoolName}</span></div>
        <button onClick={async () => { await signOut(); nav('/', { replace: true }); }} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 font-semibold text-kpi-red shadow-card"><SignOut size={22} /> Logout</button>
      </div>
    </div>
  );
}
