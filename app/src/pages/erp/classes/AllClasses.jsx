import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, SpinnerGap, Chalkboard, Table } from '@phosphor-icons/react';
import { classesApi } from '../../../lib/classesApi';
import { PageHead, btn } from '../students/common';

export default function AllClasses() {
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  useEffect(() => { classesApi.list().then((r) => setRows(r.ok ? r.data : [])); }, []);

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead group="Classes" title="All Classes">
        <Link to="/erp/classes_timetable" className={btn.ghost}><Table size={16} /> Timetable</Link>
        <Link to="/erp/classes_add" className={btn.primary}><Plus size={16} weight="bold" /> Add Class</Link>
      </PageHead>
      {!rows ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-12 text-center">
          <Chalkboard size={40} className="text-brand" />
          <p className="font-bold">No classes yet</p>
          <p className="text-sm muted">Add the classes and sections your school runs, then assign subjects and build the timetable.</p>
          <Link to="/erp/classes_add" className={`${btn.primary} mt-2`}><Plus size={16} /> Add Class</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((c) => (
            <button key={c.id} onClick={() => nav(`/erp/classes/${c.id}`)} className="card p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-black">{c.label}</p>
                  <p className="text-xs muted">{c.room ? `Room ${c.room}` : 'No room set'}</p>
                </div>
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><Chalkboard size={20} weight="fill" /></span>
              </div>
              <p className="mt-3 text-sm"><span className="muted">Class teacher:</span> <b>{c.classTeacher?.name || '—'}</b></p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-page p-2 dark:bg-slate-800">
                  <p className="text-base font-black">{c.students}{c.capacity ? <span className="text-xs font-normal muted">/{c.capacity}</span> : ''}</p><p className="muted">Students</p>
                </div>
                <div className="rounded-lg bg-page p-2 dark:bg-slate-800"><p className="text-base font-black">{c.subjects}</p><p className="muted">Subjects</p></div>
                <div className="rounded-lg bg-page p-2 dark:bg-slate-800"><p className="text-base font-black">{c.lessons}</p><p className="muted">Lessons/wk</p></div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
