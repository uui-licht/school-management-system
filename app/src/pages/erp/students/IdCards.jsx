import { useEffect, useMemo, useState } from 'react';
import { Printer, SpinnerGap, IdentificationCard, MagnifyingGlass } from '@phosphor-icons/react';
import { studentsApi, photoUrl } from '../../../lib/studentsApi';
import { call } from '../../../lib/api';
import { Barcode } from '../../../lib/code128';
import { CLASSES, SECTIONS, classLabel } from '../../../data/classes';
import { brand } from '../../../config/brand';
import { currentTheme } from '../../../lib/theme';
import { PageHead, btn, inputCls, fmtDate } from './common';

// Card size: CR80 (the standard ID / bank card), 54 × 85.6 mm, portrait. 9 cards per A4 sheet (3 × 3).
const CARD = { width: '54mm', height: '85.6mm' };
const PER_PAGE = 9;
const KEY = 'idcard-settings';
const year = new Date().getFullYear();
const DEFAULTS = { color: currentTheme().primary, validUntil: `${year + 1}-03-31`, session: `${year}-${String(year + 1).slice(2)}`, backs: true };

function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
}

function Row({ k, v }) {
  return <div className="flex gap-1 leading-tight"><span className="w-[15mm] shrink-0 text-slate-500">{k}</span><b className="truncate">{v || '—'}</b></div>;
}

function CardFront({ s, school, cfg }) {
  const url = photoUrl(s);
  return (
    <div className="avoid-break relative flex flex-col overflow-hidden rounded-[3mm] border border-slate-300 bg-white text-[7.5pt] text-slate-900" style={CARD}>
      <div className="px-[2mm] pb-[5mm] pt-[2mm] text-center text-white" style={{ background: cfg.color }}>
        {(currentTheme().logo || brand.logoUrl) && <img src={currentTheme().logo || brand.logoUrl} alt="" className="mx-auto mb-[0.5mm] h-[6mm] rounded-sm bg-white" />}
        <p className="text-[8.5pt] font-black uppercase leading-tight">{school?.name}</p>
        <p className="truncate text-[6pt] opacity-90">{[school?.city, school?.phone].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="-mt-[4mm] flex justify-center">
        {url
          ? <img src={url} alt="" className="h-[22mm] w-[18mm] rounded-[1.5mm] border-2 border-white object-cover shadow" />
          : <div className="grid h-[22mm] w-[18mm] place-items-center rounded-[1.5mm] border-2 border-white bg-slate-200 text-[16pt] font-black text-slate-500 shadow">{s.name[0]}</div>}
      </div>
      <p className="mt-[1mm] px-[2mm] text-center text-[9pt] font-black leading-tight">{s.name}</p>
      <p className="mb-[1mm] text-center text-[6.5pt] font-bold uppercase tracking-wider" style={{ color: cfg.color }}>Student · {cfg.session}</p>
      <div className="space-y-[0.4mm] px-[3mm]">
        <Row k="Father" v={s.fatherName} />
        <Row k="Class" v={classLabel(s)} />
        <Row k="Adm No" v={s.admissionNo} />
        {s.rollNo && <Row k="Roll No" v={s.rollNo} />}
        <Row k="DOB" v={fmtDate(s.dob)} />
        {s.bloodGroup && <Row k="Blood" v={s.bloodGroup} />}
      </div>
      <div className="mt-auto px-[3mm] pb-[1.5mm]">
        <Barcode value={s.admissionNo} height={30} className="h-[7mm] w-full" />
        <p className="text-center font-mono text-[6pt] tracking-widest">{s.admissionNo}</p>
      </div>
      <div className="h-[1.5mm]" style={{ background: cfg.color }} />
    </div>
  );
}

function CardBack({ s, school, cfg }) {
  return (
    <div className="avoid-break flex flex-col overflow-hidden rounded-[3mm] border border-slate-300 bg-white p-[3mm] text-[7pt] text-slate-900" style={CARD}>
      <p className="mb-[1.5mm] text-center text-[7.5pt] font-black uppercase" style={{ color: cfg.color }}>Emergency contact</p>
      <div className="space-y-[0.6mm]">
        <Row k="Guardian" v={s.fatherName} />
        <Row k="Phone" v={s.guardianPhone} />
        {s.address && <div className="leading-tight"><span className="text-slate-500">Address</span><p className="line-clamp-3 font-bold">{s.address}</p></div>}
      </div>
      <div className="my-[2mm] border-t border-dashed border-slate-300" />
      <p className="text-center leading-snug">This card is the property of <b>{school?.name}</b>. If found, please return it to:</p>
      <p className="mt-[1mm] text-center font-bold leading-snug">{[school?.address, school?.city].filter(Boolean).join(', ')}</p>
      {school?.phone && <p className="text-center font-bold">{school.phone}</p>}
      <p className="mt-[2mm] text-center">Valid until <b>{fmtDate(cfg.validUntil)}</b></p>
      <div className="mt-auto flex justify-end"><div className="w-[22mm] border-t border-slate-700 pt-[0.5mm] text-center text-[6pt] font-bold">Principal</div></div>
    </div>
  );
}

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
// For double-sided printing the backs of each row are mirrored, so they line up with their fronts.
const mirrorRows = (page) => chunk(page, 3).flatMap((row) => [...row, ...Array(3 - row.length).fill(null)].reverse());

export default function IdCards() {
  const [f, setF] = useState({ className: '', section: '', q: '' });
  const [students, setStudents] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [school, setSchool] = useState(null);
  const [cfg, setCfg] = useState(loadSettings);
  useEffect(() => { call('GET', '/api/students/school-info').then((r) => r.ok && setSchool(r.data)); }, []);
  useEffect(() => {
    setStudents(null);
    const t = setTimeout(() => studentsApi.list({ ...f, limit: 1000 }).then((r) => {
      const items = r.ok ? r.data.items : [];
      setStudents(items);
      setPicked(new Set(items.map((s) => s.id)));
    }), 200);
    return () => clearTimeout(t);
  }, [f]);
  const setC = (patch) => setCfg((c) => { const n = { ...c, ...patch }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const chosen = useMemo(() => (students || []).filter((s) => picked.has(s.id)), [students, picked]);
  const pages = chunk(chosen, PER_PAGE);
  const toggle = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const noPhoto = chosen.filter((s) => !s.hasPhoto).length;

  return (
    <div className="mx-auto max-w-6xl">
      <style>{'@media print { @page { size: A4 portrait; margin: 10mm; } }'}</style>
      <PageHead group="Students" title="Identity Cards">
        <button disabled={!chosen.length} onClick={() => window.print()} className={btn.primary}><Printer size={16} /> Print {chosen.length} card{chosen.length === 1 ? '' : 's'}</button>
      </PageHead>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="card p-3">
          <div className="mb-2 flex flex-wrap gap-2">
            <select value={f.className} onChange={(e) => setF({ ...f, className: e.target.value })} className={`${inputCls} sm:!w-40`} aria-label="Class">
              <option value="">All classes</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={`${inputCls} sm:!w-32`} aria-label="Section">
              <option value="">All sections</option>{SECTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
            <label className="relative flex-1"><MagnifyingGlass size={16} className="absolute left-3 top-2.5 muted" />
              <input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search name or admission no" className={`${inputCls} pl-9`} /></label>
          </div>
          {!students ? <SpinnerGap size={22} className="animate-spin text-brand" /> : (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-line dark:border-slate-700">
              <label className="flex items-center gap-2 border-b border-line bg-page p-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
                <input type="checkbox" checked={students.length > 0 && picked.size === students.length} onChange={(e) => setPicked(e.target.checked ? new Set(students.map((s) => s.id)) : new Set())} />
                Select all ({students.length} active students)</label>
              {students.length === 0 && <p className="p-3 text-sm muted">No students.</p>}
              {students.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 p-2 text-sm hover:bg-page dark:hover:bg-slate-800">
                  <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} />
                  <span className="font-bold">{s.name}</span><span className="text-xs muted">{classLabel(s)} · {s.admissionNo}{s.hasPhoto ? '' : ' · no photo'}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        <div className="card space-y-3 p-3">
          <p className="text-xs font-bold uppercase muted">Card settings</p>
          <label className="flex items-center justify-between gap-2 text-sm font-semibold">Card colour
            <input type="color" value={cfg.color} onChange={(e) => setC({ color: e.target.value })} className="h-8 w-14 cursor-pointer rounded border border-line" /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Session</span><input value={cfg.session} onChange={(e) => setC({ session: e.target.value })} className={inputCls} /></label>
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Valid until</span><input type="date" value={cfg.validUntil} onChange={(e) => setC({ validUntil: e.target.value })} className={inputCls} /></label>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={cfg.backs} onChange={(e) => setC({ backs: e.target.checked })} /> Print backs (for double-sided printing)</label>
          {noPhoto > 0 && <p className="rounded-lg bg-kpi-amber/15 p-2 text-xs font-semibold text-kpi-amber">{noPhoto} selected student{noPhoto > 1 ? 's have' : ' has'} no photo. Add photos in Student Photos.</p>}
          <p className="text-xs muted">Standard card size 54 × 86 mm, 9 per A4 sheet. The barcode is the admission number, so the QR/Barcode attendance scanner reads it.</p>
        </div>
      </div>

      <div className="print-area">
        {pages.map((page, i) => (
          <div key={i}>
            <div className={`mx-auto mb-6 grid w-fit grid-cols-3 gap-[3mm] ${cfg.backs || i < pages.length - 1 ? 'page-break' : ''}`}>
              {page.map((s) => <CardFront key={s.id} s={s} school={school} cfg={cfg} />)}
            </div>
            {cfg.backs && (
              <div className={`mx-auto mb-6 grid w-fit grid-cols-3 gap-[3mm] ${i < pages.length - 1 ? 'page-break' : ''}`}>
                {mirrorRows(page).map((s, j) => (s ? <CardBack key={s.id} s={s} school={school} cfg={cfg} /> : <div key={`e${j}`} style={CARD} />))}
              </div>
            )}
          </div>
        ))}
        {chosen.length === 0 && students && <div className="card grid place-items-center p-10 text-sm muted no-print"><IdentificationCard size={32} />Select students to see their cards.</div>}
      </div>
    </div>
  );
}
