import {
  Circle, Student, ChalkboardTeacher, UsersThree, Coins, Receipt, UserCheck, TrendUp, TrendDown,
  ChartPieSlice, ChartBar, Warning, Table, Cake, Megaphone, CalendarBlank,
} from '@phosphor-icons/react';

// Only the icons the UI uses, so the bundle stays small.
const Icons = {
  Circle, Student, ChalkboardTeacher, UsersThree, Coins, Receipt, UserCheck, TrendUp, TrendDown,
  ChartPieSlice, ChartBar, Warning, Table, Cake, Megaphone, CalendarBlank,
};

const kpiBg = { red: 'bg-kpi-red', blue: 'bg-kpi-blue', green: 'bg-kpi-green', amber: 'bg-kpi-amber', purple: 'bg-kpi-purple' };
const tints = {
  pink: 'bg-[#FDE2E4] text-[#E5486B]',
  green: 'bg-[#DFF5E6] text-[#27AE60]',
  indigo: 'bg-[#E3E6FD] text-[#4F5BD5]',
};

export function Icon({ name, ...props }) {
  const C = Icons[name] || Icons.Circle;
  return <C {...props} />;
}

/** Solid-colour KPI card with a watermark icon (video design). */
export function KpiCard({ label, value, color, icon }) {
  return (
    <div className={`relative overflow-hidden rounded-xl ${kpiBg[color]} p-4 text-white shadow-card`}>
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/20">
          <Icon name={icon} size={22} weight="fill" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-white/85">{label}</p>
          <p className="text-2xl font-black leading-tight">{value}</p>
        </div>
      </div>
      <Icon name={icon} size={72} weight="fill" className="pointer-events-none absolute -bottom-3 -right-2 opacity-20" />
    </div>
  );
}

/** White mini-stat card with a round pastel icon. */
export function MiniStat({ label, value, caption, tint, icon }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${tints[tint]}`}>
        <Icon name={icon} size={20} weight="bold" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium muted">{label}</p>
        <p className="text-xl font-black">{value}</p>
        <p className="truncate text-[11px] muted">{caption}</p>
      </div>
    </div>
  );
}

/** Card with title row and optional VIEW ALL / action. */
export function Panel({ title, icon, action, onAction, children, className = '', bodyClass = 'p-4' }) {
  return (
    <section className={`card flex flex-col ${className}`}>
      <header className="flex items-center justify-between border-b border-line px-4 py-3 dark:border-slate-800">
        <h3 className="card-title flex items-center gap-2">
          {icon && <Icon name={icon} size={16} weight="bold" className="text-brand" />}
          {title}
        </h3>
        {action && (
          <button onClick={onAction} className="rounded-full bg-brand/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-brand hover:bg-brand/20">
            {action}
          </button>
        )}
      </header>
      <div className={`flex-1 ${bodyClass}`}>{children}</div>
    </section>
  );
}

export function Badge({ children, tone = 'red' }) {
  const t = { red: 'bg-[#E53935] text-white', green: 'bg-[#22B455] text-white', gray: 'bg-slate-100 text-slate-600' }[tone];
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${t}`}>{children}</span>;
}

export function EmptyState({ icon, title, hint }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 py-6 text-center">
      <Icon name={icon} size={30} className="text-slate-400" />
      <p className="mt-1 text-sm font-bold">{title}</p>
      <p className="text-[11px] uppercase tracking-wide muted">{hint}</p>
    </div>
  );
}
