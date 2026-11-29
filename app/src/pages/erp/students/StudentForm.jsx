import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Camera, X, SpinnerGap, FloppyDisk, ArrowLeft } from '@phosphor-icons/react';
import { studentsApi, photoUrl, readPhoto } from '../../../lib/studentsApi';
import { CLASSES, SECTIONS, BLOOD_GROUPS } from '../../../data/classes';
import { PageHead, btn, inputCls } from './common';
import { formBuilderApi } from './FormBuilder';

// Field list is an assumption (no source shows the real admission form): the
// standard fields of a Pakistani school admission register. 
// Local date (not UTC: Pakistan is UTC+5, so UTC shows yesterday before 5 AM).
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const CODES = ['+92', '+971', '+966', '+44', '+1'];
const splitPhone = (v) => { const m = /^(\+\d{1,4}) (\d+)$/.exec(v || ''); return m ? [m[1], m[2]] : ['+92', '']; };

const empty = {
  admissionNo: '', rollNo: '', name: '', fatherName: '', gender: '', dob: '', bform: '',
  className: '', section: '', admissionDate: today(), phoneCode: '+92', phone: '', waCode: '+92', wa: '',
  email: '', address: '', previousSchool: '', bloodGroup: '', status: 'active',
};

function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = 'Required.';
  if (!f.fatherName.trim()) e.fatherName = 'Required.';
  if (!f.gender) e.gender = 'Select gender.';
  if (!f.dob) e.dob = 'Required.';
  else if (f.dob > today()) e.dob = 'Date of birth cannot be in the future.';
  if (f.bform && f.bform.replace(/\D/g, '').length !== 13) e.bform = 'B-Form / CNIC must be 13 digits.';
  if (!f.className) e.className = 'Select a class.';
  if (!f.admissionDate) e.admissionDate = 'Required.';
  if (!/^\d{7,12}$/.test(f.phone)) e.guardianPhone = 'Enter a valid number.';
  if (f.wa && !/^\d{7,12}$/.test(f.wa)) e.whatsapp = 'Enter a valid number.';
  if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email.';
  return e;
}

function Field({ label, req, error, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
        {label} {req && <span className="text-kpi-red">*</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs font-semibold text-kpi-red">{error}</span>}
    </label>
  );
}

function Section({ title, children }) {
  return (
    <section className="card p-5">
      <h2 className="mb-4 text-sm font-black uppercase tracking-wide text-brand">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

export default function StudentForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const fileRef = useRef(null);
  const [f, setF] = useState(empty);
  const [photo, setPhoto] = useState(null);       // new data URL
  const [existing, setExisting] = useState(null); // current student (edit)
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(editing);
  const [saved, setSaved] = useState(null);
  // Form Builder: the school's extra fields and hidden optional fields.
  const [cfg, setCfg] = useState({ fields: [], hidden: [] });
  const [custom, setCustom] = useState({});
  useEffect(() => { formBuilderApi.get().then((r) => r.ok && setCfg({ fields: r.data.fields, hidden: r.data.hidden })); }, []);
  const show = (k) => !cfg.hidden.includes(k);

  useEffect(() => {
    if (editing) {
      studentsApi.get(id).then((r) => {
        setLoading(false);
        if (!r.ok) return setFormError(r.data.error || 'Could not load student.');
        const s = r.data;
        const [pc, p] = splitPhone(s.guardianPhone);
        const [wc, w] = splitPhone(s.whatsapp);
        setExisting(s);
        setCustom(Object.fromEntries((s.custom || []).filter((c) => c.value !== null).map((c) => [c.fieldId, c.value])));
        setF({
          admissionNo: s.admissionNo, rollNo: s.rollNo || '', name: s.name, fatherName: s.fatherName, gender: s.gender, dob: s.dob,
          bform: s.bform || '', className: s.className, section: s.section || '', admissionDate: s.admissionDate,
          phoneCode: pc, phone: p, waCode: wc, wa: w, email: s.email || '', address: s.address || '',
          previousSchool: s.previousSchool || '', bloodGroup: s.bloodGroup || '', status: s.status,
        });
      });
    } else {
      studentsApi.nextAdmissionNo().then((r) => r.ok && setF((x) => ({ ...x, admissionNo: x.admissionNo || r.data.admissionNo })));
    }
  }, [id, editing]);

  const set = (k) => (e) => {
    let v = e.target.value;
    if (k === 'phone' || k === 'wa') v = v.replace(/\D/g, '').slice(0, 12);
    if (k === 'bform') v = v.replace(/[^\d-]/g, '').slice(0, 15);
    setF((x) => ({ ...x, [k]: v }));
  };

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { setPhoto(await readPhoto(file)); setRemovePhoto(false); setErrors((x) => ({ ...x, photo: undefined })); }
    catch (err) { setErrors((x) => ({ ...x, photo: err.message })); }
  }

  async function submit(e, addAnother = false) {
    e?.preventDefault();
    setFormError('');
    const v = validate(f);
    setErrors(v);
    if (Object.keys(v).length) return setFormError('Please fix the highlighted fields.');
    setBusy(true);
    const body = {
      admissionNo: f.admissionNo.trim(), rollNo: f.rollNo, name: f.name, fatherName: f.fatherName, gender: f.gender, dob: f.dob,
      bform: f.bform, className: f.className, section: f.section, admissionDate: f.admissionDate,
      guardianPhone: `${f.phoneCode} ${f.phone}`, whatsapp: f.wa ? `${f.waCode} ${f.wa}` : '', email: f.email, address: f.address,
      previousSchool: f.previousSchool, bloodGroup: f.bloodGroup, status: f.status, custom,
      ...(photo && { photo }), ...(removePhoto && { removePhoto: true }),
    };
    const r = editing ? await studentsApi.update(id, body) : await studentsApi.create(body);
    setBusy(false);
    if (!r.ok) {
      setErrors(r.data.fields || {});
      return setFormError(r.data.error || 'Could not save.');
    }
    if (editing) return nav(`/erp/students/${id}`);
    if (addAnother) {
      setSaved(r.data);
      setPhoto(null);
      setErrors({});
      setF({ ...empty, className: f.className, section: f.section, admissionDate: f.admissionDate });
      setCustom({});
      studentsApi.nextAdmissionNo().then((x) => x.ok && setF((y) => ({ ...y, admissionNo: x.data.admissionNo })));
      window.scrollTo?.(0, 0);
      return;
    }
    nav(`/erp/students/${r.data.id}`);
  }

  if (loading) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;

  const currentPhoto = photo || (!removePhoto && existing && photoUrl(existing));

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-5xl space-y-4">
      <PageHead title={editing ? `Edit ${existing?.name ?? 'Student'}` : 'New Admission'}>
        <Link to={editing ? `/erp/students/${id}` : '/erp/students_directory'} className={btn.ghost}><ArrowLeft size={16} /> Back</Link>
      </PageHead>

      {saved && (
        <div className="rounded-xl border border-kpi-green/30 bg-[#DFF5E6] p-3 text-sm text-slate-800">
          <b>{saved.name}</b> admitted ({saved.admissionNo}). <Link to={`/erp/students/${saved.id}`} className="font-bold text-brand">View profile</Link>
        </div>
      )}

      <section className="card flex flex-wrap items-center gap-5 p-5">
        <div className="relative">
          {currentPhoto ? (
            <img src={currentPhoto} alt="Student" className="h-24 w-24 rounded-xl object-cover" />
          ) : (
            <span className="grid h-24 w-24 place-items-center rounded-xl border-2 border-dashed border-slate-300 text-slate-400"><Camera size={30} /></span>
          )}
          {currentPhoto && (
            <button type="button" aria-label="Remove photo" onClick={() => { setPhoto(null); setRemovePhoto(true); }}
              className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-kpi-red text-white"><X size={12} weight="bold" /></button>
          )}
        </div>
        <div>
          <p className="font-bold">Student Photo</p>
          <p className="text-xs muted">Optional. PNG or JPG; resized automatically.</p>
          <button type="button" onClick={() => fileRef.current?.click()} className={`${btn.ghost} mt-2`}><Camera size={16} /> {currentPhoto ? 'Change photo' : 'Upload photo'}</button>
          {errors.photo && <p className="mt-1 text-xs font-semibold text-kpi-red">{errors.photo}</p>}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={pick} />
        </div>
      </section>

      <Section title="Admission">
        <Field label="Admission No" error={errors.admissionNo}>
          <input value={f.admissionNo} onChange={set('admissionNo')} placeholder="Auto" className={inputCls} />
        </Field>
        <Field label="Admission Date" req error={errors.admissionDate}>
          <input type="date" value={f.admissionDate} onChange={set('admissionDate')} className={inputCls} />
        </Field>
        {show('rollNo') && <Field label="Roll No" error={errors.rollNo}>
          <input value={f.rollNo} onChange={set('rollNo')} className={inputCls} />
        </Field>}
        <Field label="Class" req error={errors.className}>
          <select value={f.className} onChange={set('className')} className={inputCls}>
            <option value="">Select class</option>
            {CLASSES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Section" error={errors.section}>
          <select value={f.section} onChange={set('section')} className={inputCls}>
            <option value="">No section</option>
            {SECTIONS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        {editing && (
          <Field label="Status" error={errors.status}>
            <select value={f.status} onChange={set('status')} className={inputCls}>
              <option value="active">Active</option>
              <option value="left">Left school</option>
              <option value="graduated">Graduated</option>
            </select>
          </Field>
        )}
      </Section>

      <Section title="Student Details">
        <Field label="Full Name" req error={errors.name}><input value={f.name} onChange={set('name')} className={inputCls} /></Field>
        <Field label="Father / Guardian Name" req error={errors.fatherName}><input value={f.fatherName} onChange={set('fatherName')} className={inputCls} /></Field>
        <Field label="Gender" req error={errors.gender}>
          <select value={f.gender} onChange={set('gender')} className={inputCls}>
            <option value="">Select</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </Field>
        <Field label="Date of Birth" req error={errors.dob}><input type="date" max={today()} value={f.dob} onChange={set('dob')} className={inputCls} /></Field>
        {show('bform') && <Field label="B-Form / CNIC No" error={errors.bform}><input value={f.bform} onChange={set('bform')} placeholder="13 digits" inputMode="numeric" className={inputCls} /></Field>}
        {show('bloodGroup') && <Field label="Blood Group" error={errors.bloodGroup}>
          <select value={f.bloodGroup} onChange={set('bloodGroup')} className={inputCls}>
            <option value="">Unknown</option>
            {BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
          </select>
        </Field>}
        {show('previousSchool') && <Field label="Previous School" error={errors.previousSchool} className="sm:col-span-2 lg:col-span-3">
          <input value={f.previousSchool} onChange={set('previousSchool')} className={inputCls} />
        </Field>}
      </Section>

      <Section title="Contact">
        <Field label="Guardian Phone" req error={errors.guardianPhone}>
          <div className="flex gap-2">
            <select value={f.phoneCode} onChange={set('phoneCode')} className={`${inputCls} !w-24`} aria-label="Country code">{CODES.map((c) => <option key={c}>{c}</option>)}</select>
            <input value={f.phone} onChange={set('phone')} inputMode="numeric" placeholder="3001234567" className={inputCls} />
          </div>
        </Field>
        {show('whatsapp') && <Field label="WhatsApp" error={errors.whatsapp}>
          <div className="flex gap-2">
            <select value={f.waCode} onChange={set('waCode')} className={`${inputCls} !w-24`} aria-label="WhatsApp country code">{CODES.map((c) => <option key={c}>{c}</option>)}</select>
            <input value={f.wa} onChange={set('wa')} inputMode="numeric" placeholder="3001234567" className={inputCls} />
          </div>
        </Field>}
        {show('email') && <Field label="Email" error={errors.email}><input type="email" value={f.email} onChange={set('email')} className={inputCls} /></Field>}
        {show('address') && <Field label="Address" error={errors.address} className="sm:col-span-2 lg:col-span-3">
          <textarea rows={2} value={f.address} onChange={set('address')} className={`${inputCls} resize-none`} />
        </Field>}
      </Section>

      {cfg.fields.length > 0 && (
        <Section title="Additional information">
          {cfg.fields.map((cf) => {
            const v = custom[cf.id] ?? '';
            const setC = (val) => setCustom((x) => ({ ...x, [cf.id]: val }));
            const err = errors[`custom_${cf.id}`];
            return (
              <Field key={cf.id} label={cf.label} req={cf.required} error={err} className={cf.type === 'textarea' ? 'sm:col-span-2 lg:col-span-3' : ''}>
                {cf.type === 'textarea' ? <textarea rows={2} value={v} onChange={(e) => setC(e.target.value)} className={`${inputCls} resize-y`} />
                  : cf.type === 'select' ? (
                    <select value={v} onChange={(e) => setC(e.target.value)} className={inputCls}>
                      <option value="">Select</option>{cf.options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : cf.type === 'yesno' ? (
                    <select value={v} onChange={(e) => setC(e.target.value)} className={inputCls}>
                      <option value="">—</option><option value="yes">Yes</option><option value="no">No</option>
                    </select>
                  ) : <input type={cf.type === 'number' ? 'number' : cf.type === 'date' ? 'date' : 'text'} value={v} onChange={(e) => setC(e.target.value)} className={inputCls} />}
                {cf.help && <span className="mt-1 block text-xs muted">{cf.help}</span>}
              </Field>
            );
          })}
        </Section>
      )}

      {formError && <p className="text-sm font-semibold text-kpi-red">{formError}</p>}
      <div className="flex flex-wrap justify-end gap-2 pb-6">
        {!editing && (
          <button type="button" disabled={busy} onClick={(e) => submit(e, true)} className={btn.ghost}>Save & add another</button>
        )}
        <button disabled={busy} className={btn.primary}>
          {busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} {editing ? 'Save Changes' : 'Admit Student'}
        </button>
      </div>
    </form>
  );
}
