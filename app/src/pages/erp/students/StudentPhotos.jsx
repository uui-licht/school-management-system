import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, SpinnerGap } from '@phosphor-icons/react';
import { studentsApi, readPhoto } from '../../../lib/studentsApi';
import { CLASSES, SECTIONS, classLabel } from '../../../data/classes';
import { PageHead, StudentAvatar, inputCls } from './common';

export default function StudentPhotos() {
  const [f, setF] = useState({ className: '', section: '', missing: false });
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const target = useRef(null);

  useEffect(() => {
    setLoading(true);
    studentsApi.list({ className: f.className, section: f.section, status: 'active', limit: 1000 }).then((r) => {
      setLoading(false);
      setList(r.ok ? r.data.items : []);
    });
  }, [f.className, f.section]);

  function choose(s) { target.current = s; fileRef.current?.click(); }

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    const s = target.current;
    if (!file || !s) return;
    setError('');
    setBusyId(s.id);
    try {
      const data = await readPhoto(file);
      const r = await studentsApi.setPhoto(s.id, data);
      if (!r.ok) throw new Error(r.data.error);
      setList((l) => l.map((x) => (x.id === s.id ? r.data : x)));
    } catch (err) { setError(err.message); }
    setBusyId(null);
  }

  const shown = f.missing ? list.filter((s) => !s.hasPhoto) : list;
  const withPhoto = list.filter((s) => s.hasPhoto).length;

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHead title="Student Photos" />
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-3">
        <select value={f.className} onChange={(e) => setF({ ...f, className: e.target.value })} className={`${inputCls} sm:!w-44`} aria-label="Class">
          <option value="">All classes</option>
          {CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={`${inputCls} sm:!w-36`} aria-label="Section">
          <option value="">All sections</option>
          {SECTIONS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={f.missing} onChange={(e) => setF({ ...f, missing: e.target.checked })} /> Only missing photos
        </label>
        <p className="ml-auto text-sm muted">{withPhoto} of {list.length} have photos</p>
      </div>
      {error && <p className="mb-3 text-sm font-semibold text-kpi-red">{error}</p>}
      <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={upload} />

      {loading ? (
        <p className="p-10 text-center text-brand"><SpinnerGap size={24} className="inline animate-spin" /></p>
      ) : shown.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">{list.length ? 'Every student here has a photo.' : 'No active students.'}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {shown.map((s) => (
            <div key={s.id} className="card flex flex-col items-center p-4 text-center">
              <div className="relative">
                <StudentAvatar s={s} size={88} />
                <button
                  onClick={() => choose(s)}
                  disabled={busyId === s.id}
                  aria-label={`Upload photo for ${s.name}`}
                  className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-brand text-white shadow"
                >
                  {busyId === s.id ? <SpinnerGap size={16} className="animate-spin" /> : <Camera size={16} />}
                </button>
              </div>
              <Link to={`/erp/students/${s.id}`} className="mt-2 line-clamp-1 text-sm font-bold hover:text-brand">{s.name}</Link>
              <p className="text-xs muted">{classLabel(s)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
