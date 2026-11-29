import { Student as StudentIcon } from '@phosphor-icons/react';
import { photoUrl } from '../../../lib/studentsApi';

export function PageHead({ group = 'Students', title, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide muted">{group}</p>
        <h1 className="text-2xl font-black">{title}</h1>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function StudentAvatar({ s, size = 36 }) {
  const url = photoUrl(s);
  return url ? (
    <img src={url} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className={`grid shrink-0 place-items-center rounded-full text-white ${s.gender === 'female' ? 'bg-kpi-purple' : 'bg-kpi-blue'}`}
      style={{ width: size, height: size }}
    >
      <StudentIcon size={size * 0.55} weight="fill" />
    </span>
  );
}

const statusTone = {
  active: 'bg-[#DFF5E6] text-kpi-green',
  left: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  graduated: 'bg-[#E3E6FD] text-[#4F5BD5]',
};
export const StatusPill = ({ status }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusTone[status]}`}>{status}</span>
);

export const btn = {
  primary: 'inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-60',
  ghost: 'inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800',
  danger: 'inline-flex items-center gap-2 rounded-lg border border-kpi-red/40 bg-white px-4 py-2 text-sm font-bold text-kpi-red hover:bg-[#FDE2E4] dark:bg-slate-900',
};
export const inputCls =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 dark:border-slate-700 dark:bg-slate-900';

export const fmtDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
