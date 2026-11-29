import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SpinnerGap, FloppyDisk, ArrowLeft } from '@phosphor-icons/react';
import { classesApi } from '../../../lib/classesApi';
import { staffApi } from '../../../lib/staffApi';
import { CLASSES, SECTIONS } from '../../../data/classes';
import { PageHead, btn, inputCls } from '../students/common';

/** Add Class, or edit when the URL has :id. */
export default function ClassForm() {
  const { id } = useParams();
  const editing = !!id;
  const nav = useNavigate();
  const [f, setF] = useState({ className: '', section: '', classTeacherId: '', room: '', capacity: '' });
  const [teachers, setTeachers] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    staffApi.list({ status: 'active' }).then((r) => r.ok && setTeachers(r.data.items));
    if (editing) {
      classesApi.get(id).then((r) => r.ok && setF({ className: r.data.className, section: r.data.section || '', classTeacherId: r.data.classTeacher?.id || '',
        room: r.data.room || '', capacity: r.data.capacity ?? '' }));
    }
  }, [id, editing]);

  const set = (k) => (e) => setF({ ...f, [k]: k === 'capacity' ? e.target.value.replace(/\D/g, '').slice(0, 3) : e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!f.className) { setErrors({ className: 'Select a class.' }); return; }
    setBusy(true);
    const body = { ...f, classTeacherId: f.classTeacherId || null, capacity: f.capacity === '' ? null : Number(f.capacity) };
    const r = editing ? await classesApi.update(id, body) : await classesApi.create(body);
    setBusy(false);
    if (!r.ok) { setErrors(r.data.fields || {}); return setError(r.data.error); }
    nav(`/erp/classes/${r.data.id}`);
  }



  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-2xl">
      <PageHead group="Classes" title={editing ? 'Edit Class' : 'Add Class'}>
        <Link to={editing ? `/erp/classes/${id}` : '/erp/classes_all'} className={btn.ghost}><ArrowLeft size={16} /> Back</Link>
      </PageHead>
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <FieldBox errors={errors} label="Class" req name="className">
          <select value={f.className} onChange={set('className')} className={inputCls}>
            <option value="">Select class</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </FieldBox>
        <FieldBox errors={errors} label="Section" name="section">
          <select value={f.section} onChange={set('section')} className={inputCls}>
            <option value="">No section</option>{SECTIONS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </FieldBox>
        <FieldBox errors={errors} label="Class Teacher" name="classTeacherId">
          <select value={f.classTeacherId} onChange={set('classTeacherId')} className={inputCls}>
            <option value="">None</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.designation})</option>)}
          </select>
        </FieldBox>
        <FieldBox errors={errors} label="Room" name="room"><input value={f.room} onChange={set('room')} placeholder="e.g. R-101" className={inputCls} /></FieldBox>
        <FieldBox errors={errors} label="Capacity" name="capacity"><input value={f.capacity} onChange={set('capacity')} inputMode="numeric" placeholder="e.g. 35" className={inputCls} /></FieldBox>
      </section>
      {error && <p className="mt-3 text-sm font-semibold text-kpi-red">{error}</p>}
      <div className="mt-4 flex justify-end">
        <button disabled={busy} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} {editing ? 'Save Changes' : 'Add Class'}</button>
      </div>
    </form>
  );
}

function FieldBox({ label, req, name, errors, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold uppercase tracking-wide">{label} {req && <span className="text-kpi-red">*</span>}</span>
      {children}
      {errors[name] && <span className="mt-1 block text-xs font-semibold text-kpi-red">{errors[name]}</span>}
    </label>
  );
}
