import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MagnifyingGlass, Plus, SpinnerGap, DownloadSimple, ChalkboardTeacher, UserGear } from '@phosphor-icons/react';
import { staffApi } from '../../../lib/staffApi';
import { rs } from '../../../lib/financeApi';
import { getSession } from '../../../lib/api';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

export function StaffAvatar({ s, size = 36 }) {
  const I = s.type === 'teacher' ? ChalkboardTeacher : UserGear;
  return (
    <span className={`grid shrink-0 place-items-center rounded-full text-white ${s.type === 'teacher' ? 'bg-kpi-green' : 'bg-kpi-amber'}`} style={{ width: size, height: size }}>
      <I size={size * 0.55} weight="fill" />
    </span>
  );
}

/** type: 'teacher' (Teacher Register) or undefined (Staff Register: everyone). */
export default function StaffRegister({ type }) {
  const nav = useNavigate();
  const isPrincipal = getSession()?.role === 'principal';
  const [f, setF] = useState({ type: type || '', status: 'active' });
  const [q, setQ] = useState('');
  const [qd, setQd] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => { const t = setTimeout(() => setQd(q), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let live = true;
    setData(null);
    staffApi.list({ ...f, q: qd }).then((r) => live && setData(r.ok ? r.data : { items: [], total: 0 }));
    return () => { live = false; };
  }, [f, qd]);

  const title = type === 'teacher' ? 'Teacher Register' : 'Staff Register';
  const addLink = type === 'teacher' ? '/erp/teachers_add' : '/erp/hr_add_staff';

  function exportCsv() {
    const cols = [['Staff No', 'staffNo'], ['Name', 'name'], ['Type', 'type'], ['Designation', 'designation'], ['Subjects', 'subjects'],
      ['Phone', 'phone'], ['Email', 'email'], ['CNIC', 'cnic'], ['Joining Date', 'joiningDate'], ['Status', 'status'],
      ...(isPrincipal ? [['Basic Salary', 'basicSalary'], ['Allowances', 'allowances']] : [])];
    const csv = [cols.map((c) => csvCell(c[0])).join(','), ...data.items.map((s) => cols.map((c) => csvCell(s[c[1]])).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group={type === 'teacher' ? 'Teachers' : 'HR & Payroll'} title={title}>
        {data?.items.length > 0 && <button onClick={exportCsv} className={btn.ghost}><DownloadSimple size={16} /> Export CSV</button>}
        {!type && <Link to="/erp/teachers_add" className={btn.ghost}><Plus size={16} /> Add Teacher</Link>}
        <Link to={addLink} className={btn.primary}><Plus size={16} weight="bold" /> {type === 'teacher' ? 'Add Teacher' : 'Add Other Staff'}</Link>
      </PageHead>

      <div className="card mb-4 grid gap-3 p-3 md:grid-cols-[2fr_1fr_1fr]">
        <label className="relative">
          <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, staff no, designation, subject, phone…" className={`${inputCls} pl-9`} />
        </label>
        {!type ? (
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={inputCls} aria-label="Type">
            <option value="">Teachers & other staff</option><option value="teacher">Teachers</option><option value="other">Other staff</option>
          </select>
        ) : <span />}
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={inputCls} aria-label="Status">
          <option value="active">Active</option><option value="left">Left</option><option value="all">All</option>
        </select>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide muted">
              {['Name', 'Staff No', 'Designation', type === 'teacher' ? 'Subjects' : 'Type', 'Phone', 'Joined', ...(isPrincipal ? ['Salary'] : [])].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {!data && <tr><td colSpan={7} className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></td></tr>}
            {data?.items.length === 0 && (
              <tr><td colSpan={7} className="p-10 text-center"><p className="font-bold">No staff found</p><p className="text-sm muted">Add your first {type === 'teacher' ? 'teacher' : 'staff member'}.</p></td></tr>
            )}
            {data?.items.map((s) => (
              <tr key={s.id} onClick={() => nav(`/erp/staff/${s.id}`)} className="cursor-pointer border-t border-line hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                <td className="px-4 py-2.5"><div className="flex items-center gap-3"><StaffAvatar s={s} /><span className="font-bold">{s.name}</span>{s.status === 'left' && <span className="text-[10px] font-bold uppercase muted">left</span>}</div></td>
                <td className="px-4 py-2.5 font-mono text-xs">{s.staffNo}</td>
                <td className="px-4 py-2.5">{s.designation}</td>
                <td className="px-4 py-2.5">{type === 'teacher' ? (s.subjects || '—') : (s.type === 'teacher' ? 'Teacher' : 'Other staff')}</td>
                <td className="px-4 py-2.5">{s.phone}</td>
                <td className="px-4 py-2.5">{fmtDate(s.joiningDate)}</td>
                {isPrincipal && <td className="px-4 py-2.5">{rs(s.basicSalary + s.allowances)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
