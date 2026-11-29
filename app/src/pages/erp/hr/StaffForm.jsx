import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SpinnerGap, FloppyDisk, ArrowLeft } from '@phosphor-icons/react';
import { staffApi, DESIGNATIONS } from '../../../lib/staffApi';
import { localToday } from '../../../lib/financeApi';
import { getSession } from '../../../lib/api';
import { PageHead, btn, inputCls } from '../students/common';

// Fields are an assumption (no source shows the staff form): standard Pakistani school HR fields.
const CODES = ['+92', '+971', '+966', '+44', '+1'];
const splitPhone = (v) => { const m = /^(\+\d{1,4}) (\d+)$/.exec(v || ''); return m ? [m[1], m[2]] : ['+92', '']; };
const empty = (type) => ({
  staffNo: '', type, name: '', guardianName: '', gender: '', cnic: '', dob: '', phoneCode: '+92', phone: '', email: '', address: '',
  designation: type === 'teacher' ? 'Teacher' : '', subjects: '', qualification: '', joiningDate: localToday(),
  basicSalary: '', allowances: '', bankAccount: '', status: 'active',
});

function Field({ label, req, error, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">{label} {req && <span className="text-kpi-red">*</span>}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-semibold text-kpi-red">{error}</span>}
    </label>
  );
}
const Section = ({ title, children }) => (
  <section className="card p-5">
    <h2 className="mb-4 text-sm font-black uppercase tracking-wide text-brand">{title}</h2>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
  </section>
);

/** type: 'teacher' | 'other' for new records; editing reads :id from the URL. */
export default function StaffForm({ type = 'other' }) {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const isPrincipal = getSession()?.role === 'principal';
  const [f, setF] = useState(empty(type));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(editing);

  useEffect(() => {
    if (editing) {
      staffApi.get(id).then((r) => {
        setLoading(false);
        if (!r.ok) return setFormError(r.data.error);
        const s = r.data;
        const [pc, p] = splitPhone(s.phone);
        setF({ ...empty(s.type), ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v ?? ''])), phoneCode: pc, phone: p,
          basicSalary: s.basicSalary != null ? String(s.basicSalary) : '', allowances: s.allowances != null ? String(s.allowances) : '' });
      });
    } else {
      setF(empty(type));
      staffApi.nextNo().then((r) => r.ok && setF((x) => ({ ...x, staffNo: x.staffNo || r.data.staffNo })));
    }
  }, [id, editing, type]);

  const set = (k) => (e) => {
    let v = e.target.value;
    if (['phone', 'basicSalary', 'allowances'].includes(k)) v = v.replace(/\D/g, '').slice(0, k === 'phone' ? 12 : 8);
    if (k === 'cnic') v = v.replace(/[^\d-]/g, '').slice(0, 15);
    setF((x) => ({ ...x, [k]: v }));
  };

  async function submit(e) {
    e.preventDefault();
    setFormError('');
    const v = {};
    if (!f.name.trim()) v.name = 'Required.';
    if (!f.gender) v.gender = 'Select gender.';
    if (!f.designation.trim()) v.designation = 'Required.';
    if (!/^\d{7,12}$/.test(f.phone)) v.phone = 'Enter a valid number.';
    if (f.cnic && f.cnic.replace(/\D/g, '').length !== 13) v.cnic = 'CNIC must be 13 digits.';
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) v.email = 'Enter a valid email.';
    if (!f.joiningDate) v.joiningDate = 'Required.';
    setErrors(v);
    if (Object.keys(v).length) return setFormError('Please fix the highlighted fields.');
    setBusy(true);
    const body = { ...f, phone: `${f.phoneCode} ${f.phone}`, basicSalary: Number(f.basicSalary || 0), allowances: Number(f.allowances || 0) };
    const r = editing ? await staffApi.update(id, body) : await staffApi.create(body);
    setBusy(false);
    if (!r.ok) { setErrors(r.data.fields || {}); return setFormError(r.data.error); }
    nav(`/erp/staff/${r.data.id}`);
  }

  if (loading) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;
  const isTeacher = f.type === 'teacher';

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-5xl space-y-4">
      <PageHead group={isTeacher ? 'Teachers' : 'HR & Payroll'} title={editing ? `Edit ${f.name || 'Staff'}` : isTeacher ? 'Add Teacher' : 'Add Other Staff'}>
        <Link to={editing ? `/erp/staff/${id}` : isTeacher ? '/erp/teachers_directory' : '/erp/hr_staff'} className={btn.ghost}><ArrowLeft size={16} /> Back</Link>
      </PageHead>

      <Section title="Job">
        <Field label="Staff No" error={errors.staffNo}><input value={f.staffNo} onChange={set('staffNo')} placeholder="Auto" className={inputCls} /></Field>
        <Field label="Staff Type" req error={errors.type}>
          <select value={f.type} onChange={set('type')} className={inputCls}><option value="teacher">Teacher</option><option value="other">Other staff</option></select>
        </Field>
        <Field label="Designation" req error={errors.designation}>
          <input list="designations" value={f.designation} onChange={set('designation')} className={inputCls} />
          <datalist id="designations">{DESIGNATIONS[f.type].map((d) => <option key={d} value={d} />)}</datalist>
        </Field>
        {isTeacher && <Field label="Subjects" error={errors.subjects}><input value={f.subjects} onChange={set('subjects')} placeholder="e.g. Maths, Physics" className={inputCls} /></Field>}
        <Field label="Qualification" error={errors.qualification}><input value={f.qualification} onChange={set('qualification')} placeholder="e.g. M.Sc Maths, B.Ed" className={inputCls} /></Field>
        <Field label="Joining Date" req error={errors.joiningDate}><input type="date" value={f.joiningDate} onChange={set('joiningDate')} className={inputCls} /></Field>
        {editing && (
          <Field label="Status" error={errors.status}>
            <select value={f.status} onChange={set('status')} className={inputCls}><option value="active">Active</option><option value="left">Left</option></select>
          </Field>
        )}
      </Section>

      <Section title="Personal">
        <Field label="Full Name" req error={errors.name}><input value={f.name} onChange={set('name')} className={inputCls} /></Field>
        <Field label="Father / Husband Name" error={errors.guardianName}><input value={f.guardianName} onChange={set('guardianName')} className={inputCls} /></Field>
        <Field label="Gender" req error={errors.gender}>
          <select value={f.gender} onChange={set('gender')} className={inputCls}><option value="">Select</option><option value="male">Male</option><option value="female">Female</option></select>
        </Field>
        <Field label="CNIC" error={errors.cnic}><input value={f.cnic} onChange={set('cnic')} placeholder="13 digits" inputMode="numeric" className={inputCls} /></Field>
        <Field label="Date of Birth" error={errors.dob}><input type="date" max={localToday()} value={f.dob} onChange={set('dob')} className={inputCls} /></Field>
      </Section>

      <Section title="Contact">
        <Field label="Phone" req error={errors.phone}>
          <div className="flex gap-2">
            <select value={f.phoneCode} onChange={set('phoneCode')} className={`${inputCls} !w-24`} aria-label="Country code">{CODES.map((c) => <option key={c}>{c}</option>)}</select>
            <input value={f.phone} onChange={set('phone')} inputMode="numeric" placeholder="3001234567" className={inputCls} />
          </div>
        </Field>
        <Field label="Email" error={errors.email}><input type="email" value={f.email} onChange={set('email')} className={inputCls} /></Field>
        <Field label="Address" error={errors.address} className="sm:col-span-2 lg:col-span-3"><textarea rows={2} value={f.address} onChange={set('address')} className={`${inputCls} resize-none`} /></Field>
      </Section>

      {isPrincipal && (
        <Section title="Salary (visible to principal only)">
          <Field label="Basic Salary (monthly)" error={errors.basicSalary}><input value={f.basicSalary} onChange={set('basicSalary')} inputMode="numeric" placeholder="0" className={inputCls} /></Field>
          <Field label="Allowances (monthly)" error={errors.allowances}><input value={f.allowances} onChange={set('allowances')} inputMode="numeric" placeholder="0" className={inputCls} /></Field>
          <Field label="Bank Account / IBAN" error={errors.bankAccount}><input value={f.bankAccount} onChange={set('bankAccount')} className={inputCls} /></Field>
        </Section>
      )}

      {formError && <p className="text-sm font-semibold text-kpi-red">{formError}</p>}
      <div className="flex justify-end pb-6">
        <button disabled={busy} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} {editing ? 'Save Changes' : 'Save'}</button>
      </div>
    </form>
  );
}
