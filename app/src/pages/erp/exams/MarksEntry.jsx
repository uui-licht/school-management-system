import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, SpinnerGap, FloppyDisk, CheckCircle } from '@phosphor-icons/react';
import { examsApi } from '../../../lib/examsApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

export default function MarksEntry() {
  const { id, paperId } = useParams();
  const [data, setData] = useState(null);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputs = useRef([]);

  useEffect(() => {
    examsApi.marks(paperId).then((r) => {
      if (!r.ok) return setMsg({ ok: false, text: r.data.error });
      setData(r.data);
      setRows(r.data.students.map((s) => ({ ...s, value: s.obtained ?? '' })));
    });
  }, [paperId]);

  const total = data?.paper.totalMarks;
  const valid = (v) => v === '' || (Number(v) >= 0 && Number(v) <= total && Number(v) * 2 === Math.round(Number(v) * 2));
  const upd = (i, patch) => { setRows((x) => x.map((r, j) => (j === i ? { ...r, ...patch } : r))); setDirty(true); setMsg(null); };

  async function save() {
    if (rows.some((r) => !r.absent && !valid(r.value))) return setMsg({ ok: false, text: `Fix the red boxes: marks must be 0–${total} (halves allowed).` });
    setBusy(true);
    const r = await examsApi.saveMarks(paperId, rows.map((x) => ({ studentId: x.id, obtained: x.absent || x.value === '' ? null : Number(x.value), absent: x.absent })));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.data.error });
    setDirty(false);
    setMsg({ ok: true, text: `Saved marks for ${r.data.saved} student(s).` });
  }

  if (!data) return msg ? <p className="text-sm font-semibold text-kpi-red">{msg.text}</p> : <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;
  const p = data.paper;
  const filled = rows.filter((r) => r.absent || r.value !== '').length;
  const pass = rows.filter((r) => !r.absent && r.value !== '' && Number(r.value) >= p.passMarks).length;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHead group={`Exams & Results · ${p.className}`} title={`${p.subject} marks`}>
        <Link to={`/erp/exams/${id}?classId=${p.classId}`} onClick={(e) => { if (dirty && !confirm('Leave without saving?')) e.preventDefault(); }} className={btn.ghost}><ArrowLeft size={16} /> Back to exam</Link>
      </PageHead>
      <p className="-mt-3 mb-4 text-sm muted">Out of <b>{p.totalMarks}</b> · pass marks <b>{p.passMarks}</b>{p.date ? ` · ${fmtDate(p.date)}` : ''} · {filled}/{rows.length} entered · {pass} passing</p>

      {rows.length === 0 ? (
        <p className="card p-10 text-center text-sm muted">No active students in this class.</p>
      ) : (
        <div className="card">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide muted">
                <th className="px-4 py-3">Roll</th><th className="px-4 py-3">Student</th><th className="px-4 py-3">Marks</th><th className="px-4 py-3">Absent</th><th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const bad = !r.absent && !valid(r.value);
                const status = r.absent ? 'Absent' : r.value === '' ? '—' : Number(r.value) >= p.passMarks ? 'Pass' : 'Fail';
                return (
                  <tr key={r.id} className="border-t border-line dark:border-slate-800">
                    <td className="px-4 py-2 muted">{r.rollNo || '—'}</td>
                    <td className="px-4 py-2"><p className="font-semibold">{r.name}</p><p className="text-xs muted">{r.admissionNo}</p></td>
                    <td className="px-4 py-2">
                      <input
                        ref={(el) => { inputs.current[i] = el; }}
                        value={r.absent ? '' : r.value}
                        disabled={r.absent}
                        onChange={(e) => upd(i, { value: e.target.value.replace(/[^\d.]/g, '').slice(0, 6) })}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); inputs.current[i + 1]?.focus(); } }}
                        inputMode="decimal"
                        aria-label={`Marks for ${r.name}`}
                        className={`${inputCls} !w-24 ${bad ? '!border-kpi-red' : ''}`}
                      />
                    </td>
                    <td className="px-4 py-2"><input type="checkbox" checked={r.absent} onChange={(e) => upd(i, { absent: e.target.checked })} aria-label={`${r.name} absent`} className="h-4 w-4" /></td>
                    <td className={`px-4 py-2 text-xs font-bold uppercase ${status === 'Pass' ? 'text-kpi-green' : status === 'Fail' || status === 'Absent' ? 'text-kpi-red' : 'muted'}`}>{status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 dark:border-slate-800">
            {msg ? <p className={`flex items-center gap-2 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.ok && <CheckCircle size={18} weight="fill" />}{msg.text}</p>
              : <span className="text-xs muted">Press Enter to move to the next student. Leave a box empty if marks aren't ready yet.</span>}
            <button onClick={save} disabled={busy || !dirty} className={btn.primary}>{busy ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />} Save marks</button>
          </div>
        </div>
      )}
    </div>
  );
}
