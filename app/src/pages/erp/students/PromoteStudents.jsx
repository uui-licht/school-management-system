import { useEffect, useState } from 'react';
import { ArrowRight, SpinnerGap, CheckCircle } from '@phosphor-icons/react';
import { studentsApi } from '../../../lib/studentsApi';
import { CLASSES, SECTIONS } from '../../../data/classes';
import { PageHead, StudentAvatar, btn, inputCls } from './common';

const GRADUATE = '__graduate__';

export default function PromoteStudents() {
  const [from, setFrom] = useState({ className: '', section: '' });
  const [to, setTo] = useState({ className: '', section: '' });
  const [list, setList] = useState([]);
  const [sel, setSel] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (!from.className) { setList([]); setSel(new Set()); return; }
    setLoading(true);
    studentsApi.list({ className: from.className, section: from.section, status: 'active', limit: 1000 }).then((r) => {
      setLoading(false);
      const items = r.ok ? r.data.items : [];
      setList(items);
      setSel(new Set(items.map((s) => s.id)));
      // suggest the next class
      const i = CLASSES.indexOf(from.className);
      setTo({ className: i >= 0 && i < CLASSES.length - 1 ? CLASSES[i + 1] : GRADUATE, section: from.section });
    });
  }, [from]);

  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = list.length > 0 && sel.size === list.length;

  async function promote() {
    setMsg(null);
    if (!sel.size) return setMsg({ ok: false, text: 'Select at least one student.' });
    if (!to.className) return setMsg({ ok: false, text: 'Select the class to promote to.' });
    const graduate = to.className === GRADUATE;
    if (!graduate && to.className === from.className && to.section === from.section) return setMsg({ ok: false, text: 'Choose a different class or section.' });
    setBusy(true);
    const r = await studentsApi.promote({ ids: [...sel], graduate, toClass: graduate ? '' : to.className, toSection: graduate ? '' : to.section });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setMsg({ ok: true, text: `${r.data.changed} student(s) ${graduate ? 'marked graduated' : `moved to ${to.className}${to.section ? ` – ${to.section}` : ''}`}.` });
    setFrom({ ...from }); // reload
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHead title="Promote Students" />
      <div className="card grid items-end gap-4 p-5 md:grid-cols-[1fr_auto_1fr]">
        <div className="grid grid-cols-2 gap-2">
          <p className="col-span-2 text-xs font-bold uppercase tracking-wide muted">From</p>
          <select value={from.className} onChange={(e) => setFrom({ ...from, className: e.target.value })} className={inputCls} aria-label="From class">
            <option value="">Select class</option>
            {CLASSES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={from.section} onChange={(e) => setFrom({ ...from, section: e.target.value })} className={inputCls} aria-label="From section">
            <option value="">All sections</option>
            {SECTIONS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <ArrowRight size={22} className="mx-auto mb-2 hidden text-brand md:block" />
        <div className="grid grid-cols-2 gap-2">
          <p className="col-span-2 text-xs font-bold uppercase tracking-wide muted">To</p>
          <select value={to.className} onChange={(e) => setTo({ ...to, className: e.target.value })} className={inputCls} aria-label="To class">
            <option value="">Select class</option>
            {CLASSES.map((c) => <option key={c}>{c}</option>)}
            <option value={GRADUATE}>Graduated (left school)</option>
          </select>
          <select value={to.section} disabled={to.className === GRADUATE} onChange={(e) => setTo({ ...to, section: e.target.value })} className={inputCls} aria-label="To section">
            <option value="">No section</option>
            {SECTIONS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {msg && (
        <p className={`mt-3 flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>
          {msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}
        </p>
      )}

      <div className="card mt-4">
        <div className="flex items-center justify-between border-b border-line px-4 py-3 dark:border-slate-800">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(list.map((s) => s.id)))} disabled={!list.length} />
            {sel.size} of {list.length} selected
          </label>
          <button onClick={promote} disabled={busy || !sel.size} className={btn.primary}>
            {busy && <SpinnerGap size={16} className="animate-spin" />} Promote Selected
          </button>
        </div>
        {loading ? (
          <p className="p-8 text-center text-brand"><SpinnerGap size={22} className="inline animate-spin" /></p>
        ) : !from.className ? (
          <p className="p-8 text-center text-sm muted">Choose a class to list its active students.</p>
        ) : list.length === 0 ? (
          <p className="p-8 text-center text-sm muted">No active students in this class.</p>
        ) : (
          <ul className="divide-y divide-line dark:divide-slate-800">
            {list.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
                  <StudentAvatar s={s} size={32} />
                  <span className="flex-1 font-semibold">{s.name}</span>
                  <span className="text-xs muted">{s.admissionNo} · {s.section ? `Sec ${s.section}` : 'No section'}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
