import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PencilSimple, ArrowLeft, Trash, SpinnerGap, Phone, WhatsappLogo } from '@phosphor-icons/react';
import { studentsApi } from '../../../lib/studentsApi';
import { classLabel } from '../../../data/classes';
import { getSession } from '../../../lib/api';
import { PageHead, StudentAvatar, StatusPill, btn, fmtDate } from './common';
import StudentDocs from './StudentDocs';

function Row({ label, value }) {
  return (
    <div className="border-b border-line py-2.5 last:border-0 dark:border-slate-800">
      <p className="text-[11px] font-bold uppercase tracking-wide muted">{label}</p>
      <p className="mt-0.5 font-semibold">{value || '—'}</p>
    </div>
  );
}

function age(dob) {
  const d = new Date(`${dob}T00:00:00`), n = new Date();
  let a = n.getFullYear() - d.getFullYear();
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a -= 1;
  return a;
}

export default function StudentProfile() {
  const { id } = useParams();
  const nav = useNavigate();
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const isPrincipal = getSession()?.role === 'principal';

  useEffect(() => {
    studentsApi.get(id).then((r) => (r.ok ? setS(r.data) : setError(r.data.error || 'Could not load student.')));
  }, [id]);

  async function del() {
    const r = await studentsApi.remove(id);
    if (!r.ok) return setError(r.data.error);
    nav('/erp/students_directory', { replace: true });
  }

  if (error) return <p className="text-sm font-semibold text-kpi-red">{error} <Link to="/erp/students_directory" className="text-brand">Back to register</Link></p>;
  if (!s) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;

  const wa = s.whatsapp?.replace(/\D/g, '');
  return (
    <div className="mx-auto max-w-5xl">
      <PageHead title="Student Profile">
        <Link to="/erp/students_directory" className={btn.ghost}><ArrowLeft size={16} /> Register</Link>
        <Link to={`/erp/students/${id}/edit`} className={btn.primary}><PencilSimple size={16} /> Edit</Link>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <aside className="card flex flex-col items-center p-6 text-center">
          <StudentAvatar s={s} size={112} />
          <h2 className="mt-3 text-xl font-black">{s.name}</h2>
          <p className="text-sm muted">{s.gender === 'female' ? 'D/o' : 'S/o'} {s.fatherName}</p>
          <div className="mt-2 flex gap-2"><StatusPill status={s.status} /></div>
          <div className="mt-4 grid w-full grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg bg-page p-2 dark:bg-slate-800"><p className="text-[10px] uppercase muted">Class</p><p className="font-bold">{classLabel(s)}</p></div>
            <div className="rounded-lg bg-page p-2 dark:bg-slate-800"><p className="text-[10px] uppercase muted">Adm. No</p><p className="font-mono font-bold">{s.admissionNo}</p></div>
          </div>
          <div className="mt-4 flex w-full gap-2">
            <a href={`tel:${s.guardianPhone.replace(/\s/g, '')}`} className={`${btn.ghost} flex-1 justify-center`}><Phone size={16} /> Call</a>
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={`${btn.ghost} flex-1 justify-center`}><WhatsappLogo size={16} className="text-[#25D366]" /> WhatsApp</a>}
          </div>
        </aside>

        <div className="space-y-4">
          <section className="card grid gap-x-6 p-5 sm:grid-cols-2">
            <h3 className="mb-1 text-sm font-black uppercase tracking-wide text-brand sm:col-span-2">Personal</h3>
            <Row label="Date of Birth" value={`${fmtDate(s.dob)} (${age(s.dob)} years)`} />
            <Row label="Gender" value={s.gender === 'female' ? 'Female' : 'Male'} />
            <Row label="B-Form / CNIC" value={s.bform} />
            <Row label="Blood Group" value={s.bloodGroup} />
          </section>
          <section className="card grid gap-x-6 p-5 sm:grid-cols-2">
            <h3 className="mb-1 text-sm font-black uppercase tracking-wide text-brand sm:col-span-2">Academic</h3>
            <Row label="Admission Date" value={fmtDate(s.admissionDate)} />
            <Row label="Roll No" value={s.rollNo} />
            <Row label="Previous School" value={s.previousSchool} />
          </section>
          <section className="card grid gap-x-6 p-5 sm:grid-cols-2">
            <h3 className="mb-1 text-sm font-black uppercase tracking-wide text-brand sm:col-span-2">Contact</h3>
            <Row label="Guardian Phone" value={s.guardianPhone} />
            <Row label="WhatsApp" value={s.whatsapp} />
            <Row label="Email" value={s.email} />
            <Row label="Address" value={s.address} />
          </section>

          {s.custom?.length > 0 && (
            <section className="card grid gap-x-6 p-5 sm:grid-cols-2">
              <h3 className="mb-1 text-sm font-black uppercase tracking-wide text-brand sm:col-span-2">Additional information</h3>
              {s.custom.map((c) => (
                <Row key={c.fieldId} label={c.label}
                  value={c.value === null ? null : c.type === 'yesno' ? (c.value === 'yes' ? 'Yes' : 'No') : c.type === 'date' ? fmtDate(c.value) : c.value} />
              ))}
            </section>
          )}

          <section className="card p-5">
            <h3 className="mb-3 text-sm font-black uppercase tracking-wide text-brand">Documents</h3>
            <StudentDocs studentId={s.id} />
          </section>

          {isPrincipal && (
            <section className="card p-5">
              <h3 className="text-sm font-black uppercase tracking-wide text-kpi-red">Delete record</h3>
              <p className="mt-1 text-sm muted">Only for records entered by mistake. If the student left, edit and set status to <b>Left school</b> instead.</p>
              {!confirm ? (
                <button onClick={() => setConfirm(true)} className={`${btn.danger} mt-3`}><Trash size={16} /> Delete permanently</button>
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">Delete {s.name} permanently? This cannot be undone.</span>
                  <button onClick={del} className={btn.danger}>Yes, delete</button>
                  <button onClick={() => setConfirm(false)} className={btn.ghost}>Cancel</button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
