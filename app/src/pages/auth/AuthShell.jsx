import { GraduationCap, Bell, CheckCircle, ShieldCheck, TrendUp, CurrencyDollar, UsersThree } from '@phosphor-icons/react';

/** The school's logo and name (single-school installation). */
export function SchoolBrand({ school, small = false }) {
  return (
    <div className="flex items-center gap-3">
      {school?.logo ? <img src={school.logo} alt="" className={`${small ? 'h-10 w-10' : 'h-14 w-14'} rounded-lg bg-white object-contain`} />
        : <span className={`grid ${small ? 'h-10 w-10' : 'h-14 w-14'} place-items-center rounded-full bg-brand-navy text-brand-gold`}><GraduationCap size={small ? 22 : 30} weight="fill" /></span>}
      <div className="min-w-0">
        <p className={`font-black leading-tight text-brand-navy ${small ? 'text-lg' : 'text-xl'}`}>{school?.schoolName || 'School ERP'}</p>
        <p className="text-xs font-semibold text-slate-500">School management portal</p>
      </div>
    </div>
  );
}

/** Original illustration (icon composition). */
function Illustration() {
  return (
    <div className="relative mx-auto h-64 w-full max-w-sm">
      <div className="absolute inset-x-10 bottom-0 top-6 rounded-full bg-gradient-to-tr from-brand/15 via-brand-gold/20 to-transparent" />
      <div className="absolute left-1/2 top-10 grid h-32 w-32 -translate-x-1/2 place-items-center rounded-3xl bg-brand text-white shadow-xl">
        <GraduationCap size={72} weight="fill" />
      </div>
      <div className="absolute left-0 top-16 w-36 rounded-xl bg-white p-3 shadow-lg">
        <p className="text-[10px] font-bold">Fees, attendance,<br />results and more.</p>
        <p className="mt-2 flex items-center gap-1 text-xs font-black text-kpi-green"><TrendUp size={14} weight="bold" /> One place</p>
      </div>
      <div className="absolute right-0 top-4 w-40 rounded-xl bg-white p-3 shadow-lg">
        <p className="flex items-center gap-1 text-[10px] font-bold"><Bell size={12} weight="fill" className="text-kpi-red" /> Notifications</p>
        {[[CurrencyDollar, 'Fee Reminder'], [UsersThree, 'New Admission'], [CheckCircle, 'Result Published']].map(([I, t]) => (
          <p key={t} className="mt-1.5 flex items-center gap-1.5 text-[10px] text-slate-600"><I size={12} className="text-brand" />{t}</p>
        ))}
      </div>
      <div className="absolute bottom-4 right-6 grid h-12 w-12 place-items-center rounded-full bg-white text-kpi-green shadow-lg"><ShieldCheck size={26} weight="fill" /></div>
      <div className="absolute bottom-6 left-8 rounded-xl bg-white px-3 py-2 shadow-lg">
        <p className="text-[10px] font-bold">Attendance</p>
        <p className="text-sm font-black text-brand">92%</p>
      </div>
    </div>
  );
}

/** Two-panel card used by sign-in and first-run setup. */
export default function AuthShell({ school, children, wide = false }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-page p-4">
      <div className={`grid w-full overflow-hidden rounded-2xl border border-line bg-white shadow-card ${wide ? 'max-w-3xl' : 'max-w-5xl md:grid-cols-2'}`}>
        {!wide && (
          <div className="hidden flex-col bg-slate-50 p-10 md:flex">
            <h2 className="text-center text-3xl font-black leading-tight tracking-tight text-slate-900">Welcome to<br /><span className="text-brand">{school?.schoolName || 'your school'}</span></h2>
            <p className="mx-auto mt-3 max-w-xs text-center text-sm text-slate-500">Staff, teachers, students and parents sign in here.</p>
            <div className="my-auto py-6"><Illustration /></div>
          </div>
        )}
        <div className="flex flex-col justify-center p-8 md:p-12">{children}</div>
      </div>
    </div>
  );
}
