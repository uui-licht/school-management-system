import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PencilSimple, ArrowLeft, SpinnerGap, Phone } from '@phosphor-icons/react';
import { staffApi } from '../../../lib/staffApi';
import { rs, monthLabel } from '../../../lib/financeApi';
import { STATUS } from '../../../lib/attendanceApi';
import { PageHead, btn, fmtDate } from '../students/common';
import { StaffAvatar } from './StaffRegister';
import { DocsPanel } from '../students/StudentDocs';
import { getSession } from '../../../lib/api';
import { canOpen } from '../../../data/menu';

const Row = ({ label, value }) => (
  <div className="border-b border-line py-2.5 last:border-0 dark:border-slate-800">
    <p className="text-[11px] font-bold uppercase tracking-wide muted">{label}</p>
    <p className="mt-0.5 font-semibold">{value || '—'}</p>
  </div>
);

export default function StaffProfile() {
  const { id } = useParams();
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { staffApi.get(id).then((r) => (r.ok ? setS(r.data) : setError(r.data.error))); }, [id]);

  if (error) return <p className="text-sm font-semibold text-kpi-red">{error}</p>;
  if (!s) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;
  const back = s.type === 'teacher' ? '/erp/teachers_directory' : '/erp/hr_staff';

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead group={s.type === 'teacher' ? 'Teachers' : 'HR & Payroll'} title="Staff Profile">
        <Link to={back} className={btn.ghost}><ArrowLeft size={16} /> Register</Link>
        <Link to={`/erp/staff/${id}/edit`} className={btn.primary}><PencilSimple size={16} /> Edit</Link>
      </PageHead>
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="card flex flex-col items-center p-6 text-center">
          <StaffAvatar s={s} size={96} />
          <h2 className="mt-3 text-xl font-black">{s.name}</h2>
          <p className="text-sm muted">{s.designation}</p>
          <p className="mt-1 font-mono text-xs">{s.staffNo}</p>
          {s.status === 'left' && <span className="mt-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-600">Left</span>}
          <a href={`tel:${s.phone.replace(/\s/g, '')}`} className={`${btn.ghost} mt-4 w-full justify-center`}><Phone size={16} /> {s.phone}</a>
          <div className="mt-4 w-full text-left">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wide muted">Attendance this month</p>
            <div className="grid grid-cols-4 gap-1 text-center text-xs">
              {Object.entries(STATUS).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-page p-2 dark:bg-slate-800"><p className={`font-black ${v.text}`}>{s.attendanceThisMonth[k] || 0}</p><p className="muted">{v.label}</p></div>
              ))}
            </div>
          </div>
        </aside>
        <div className="space-y-4">
          <section className="card grid gap-x-6 p-5 sm:grid-cols-2">
            <h3 className="mb-1 text-sm font-black uppercase tracking-wide text-brand sm:col-span-2">Job</h3>
            <Row label="Type" value={s.type === 'teacher' ? 'Teacher' : 'Other staff'} />
            <Row label="Joining Date" value={fmtDate(s.joiningDate)} />
            {s.type === 'teacher' && <Row label="Subjects" value={s.subjects} />}
            <Row label="Qualification" value={s.qualification} />
          </section>
          <section className="card grid gap-x-6 p-5 sm:grid-cols-2">
            <h3 className="mb-1 text-sm font-black uppercase tracking-wide text-brand sm:col-span-2">Personal & Contact</h3>
            <Row label="Father / Husband" value={s.guardianName} />
            <Row label="Gender" value={s.gender === 'female' ? 'Female' : 'Male'} />
            <Row label="CNIC" value={s.cnic} />
            <Row label="Date of Birth" value={s.dob && fmtDate(s.dob)} />
            <Row label="Email" value={s.email} />
            <Row label="Address" value={s.address} />
          </section>
          {canOpen('hr_documents', getSession()) && (
            <section className="card p-5">
              <h3 className="mb-3 text-sm font-black uppercase tracking-wide text-brand">Documents</h3>
              <DocsPanel kind="staff" ownerId={s.id} />
            </section>
          )}
          {s.basicSalary !== undefined && (
            <section className="card p-5">
              <h3 className="mb-2 text-sm font-black uppercase tracking-wide text-brand">Salary</h3>
              <div className="grid gap-x-6 sm:grid-cols-3">
                <Row label="Basic" value={rs(s.basicSalary)} />
                <Row label="Allowances" value={rs(s.allowances)} />
                <Row label="Bank Account" value={s.bankAccount} />
              </div>
              {s.payslips?.length > 0 && (
                <table className="mt-3 w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase muted"><th className="py-1">Month</th><th>Net</th><th>Status</th><th>Paid on</th></tr></thead>
                  <tbody>
                    {s.payslips.map((p) => (
                      <tr key={p.id} className="border-t border-line dark:border-slate-800">
                        <td className="py-1.5">{monthLabel(p.month)}</td><td>{rs(p.net)}</td>
                        <td className={p.status === 'paid' ? 'font-bold text-kpi-green' : 'font-bold text-kpi-red'}>{p.status}</td>
                        <td>{p.paidOn ? fmtDate(p.paidOn) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
