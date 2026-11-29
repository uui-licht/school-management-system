import { useCallback, useEffect, useRef, useState } from 'react';
import { PaperPlaneRight, Plus, SpinnerGap, X, ChatCircleDots, MagnifyingGlass, Buildings, ArrowLeft } from '@phosphor-icons/react';
import { messagesApi } from '../../../lib/api';
import { PageHead, btn, inputCls } from '../students/common';

const when = (ts) => {
  if (!ts) return '';
  const d = new Date(`${ts.replace(' ', 'T')}Z`);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
const cls = (s) => (s.section ? `${s.className} – ${s.section}` : s.className);

function NewConversation({ onClose, onStarted }) {
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [student, setStudent] = useState(null);
  const [f, setF] = useState({ to: 'parent', as: 'teacher', subject: '', body: '' });
  const [error, setError] = useState('');
  useEffect(() => { const t = setTimeout(() => messagesApi.recipients(q).then((r) => r.ok && setData(r.data)), 200); return () => clearTimeout(t); }, [q]);
  useEffect(() => { if (data?.asOffice) setF((x) => ({ ...x, as: 'office' })); }, [data?.asOffice]);
  async function send(e) {
    e.preventDefault();
    const r = await messagesApi.start({ ...f, studentId: student.id });
    if (!r.ok) return setError(r.data.error);
    onStarted(r.data.id);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="New message">
      <form onSubmit={send} className="card w-full max-w-lg space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">New message</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        {!student ? (
          <div>
            <label className="relative block"><MagnifyingGlass size={16} className="absolute left-3 top-2.5 muted" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student name or admission no" className={`${inputCls} pl-9`} /></label>
            <ul className="mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line dark:divide-slate-800 dark:border-slate-700">
              {!data && <li className="p-3"><SpinnerGap className="animate-spin text-brand" /></li>}
              {data?.items.length === 0 && <li className="p-3 text-sm muted">No students. Teachers can message families of the classes they teach.</li>}
              {data?.items.map((s) => (
                <li key={s.id}><button type="button" onClick={() => { setStudent(s); setF((x) => ({ ...x, to: s.hasParentLogin ? 'parent' : 'student' })); }}
                  className="w-full p-2 text-left hover:bg-page dark:hover:bg-slate-800">
                  <p className="text-sm font-bold">{s.name} <span className="font-normal muted">· {s.fatherName}</span></p>
                  <p className="text-xs muted">{cls(s)} · {s.admissionNo} · {s.hasParentLogin ? 'parent app ✓' : 'no parent login'} · {s.hasStudentLogin ? 'student app ✓' : 'no student login'}</p>
                </button></li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between rounded-lg border border-line p-2 dark:border-slate-700">
              <div><p className="font-bold">{student.name}</p><p className="text-xs muted">{cls(student)} · {student.admissionNo}</p></div>
              <button type="button" onClick={() => setStudent(null)} className={`${btn.ghost} px-3 py-1 text-xs`}>Change</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="mb-1 block text-xs font-bold uppercase">To</span>
                <select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className={inputCls}>
                  <option value="parent" disabled={!student.hasParentLogin}>Parent{student.hasParentLogin ? '' : ' (no login)'}</option>
                  <option value="student" disabled={!student.hasStudentLogin}>Student{student.hasStudentLogin ? '' : ' (no login)'}</option>
                </select></label>
              {data?.canChooseOffice && !data.asOffice && (
                <label><span className="mb-1 block text-xs font-bold uppercase">Send as</span>
                  <select value={f.as} onChange={(e) => setF({ ...f, as: e.target.value })} className={inputCls}>
                    <option value="teacher">Me (teacher)</option><option value="office">School office</option>
                  </select></label>
              )}
            </div>
            <input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Subject" className={inputCls} />
            <textarea rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Message" className={`${inputCls} resize-y`} />
            {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
            <button disabled={!f.subject.trim() || !f.body.trim() || (!student.hasParentLogin && !student.hasStudentLogin)} className={`${btn.primary} w-full justify-center`}><PaperPlaneRight size={16} /> Send</button>
          </>
        )}
      </form>
    </div>
  );
}

function Conversation({ id, onBack, onRead }) {
  const [d, setD] = useState(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const end = useRef(null);
  const load = useCallback(() => messagesApi.get(id).then((r) => { if (r.ok) { setD(r.data); onRead(); } else setError(r.data.error); }), [id, onRead]);
  useEffect(() => { setD(null); load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [d?.messages.length]);
  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const r = await messagesApi.reply(id, text);
    if (!r.ok) return setError(r.data.error);
    setText(''); setError('');
    setD((x) => ({ ...x, messages: r.data.messages }));
    onRead();
  }
  if (!d) return <div className="grid flex-1 place-items-center">{error ? <p className="text-sm text-kpi-red">{error}</p> : <SpinnerGap size={22} className="animate-spin text-brand" />}</div>;
  const t = d.thread;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line p-3 dark:border-slate-800">
        <button onClick={onBack} className="rounded p-1 lg:hidden" aria-label="Back"><ArrowLeft size={18} /></button>
        <div className="min-w-0">
          <p className="truncate font-black">{t.subject}</p>
          <p className="truncate text-xs muted">{t.family.name} ({t.family.role}) · about {t.student.name}, {cls(t.student)} · {t.office ? 'School office' : `with ${t.with}`}</p>
        </div>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto bg-page p-3 dark:bg-slate-950">
        {d.messages.map((m) => (
          <div key={m.id} className={`flex ${m.fromSchool ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-card ${m.fromSchool ? 'rounded-br-sm bg-brand text-white' : 'rounded-bl-sm bg-white dark:bg-slate-800'}`}>
              <p className={`text-[10px] font-bold ${m.fromSchool ? 'text-white/80' : 'muted'}`}>{m.mine ? 'You' : m.sender} · {when(m.at)}</p>
              <p className="whitespace-pre-line">{m.body}</p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3 dark:border-slate-800">
        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }}
          placeholder="Write a reply (Enter to send, Shift+Enter for a new line)" className={`${inputCls} flex-1 resize-none`} />
        <button disabled={!text.trim()} className={btn.primary} aria-label="Send"><PaperPlaneRight size={16} /></button>
      </form>
      {error && <p className="px-3 pb-2 text-xs font-semibold text-kpi-red">{error}</p>}
    </div>
  );
}

/** ERP inbox: conversations with parents and students (opened from the top bar's Messages icon). */
export default function Messages() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [starting, setStarting] = useState(false);
  const load = useCallback(() => messagesApi.list().then((r) => r.ok && setData(r.data)), []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const onRead = useCallback(() => { load(); window.dispatchEvent(new Event('messages-read')); }, [load]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHead group="Communication" title="Messages">
        <button onClick={() => setStarting(true)} className={btn.primary}><Plus size={16} /> New message</button>
      </PageHead>
      <div className="card flex h-[calc(100vh-190px)] min-h-[420px] overflow-hidden">
        <div className={`w-full shrink-0 overflow-y-auto border-r border-line dark:border-slate-800 lg:w-80 ${open ? 'hidden lg:block' : ''}`}>
          {!data ? <SpinnerGap size={22} className="m-4 animate-spin text-brand" /> : data.items.length === 0 ? (
            <div className="p-6 text-center text-sm muted"><ChatCircleDots size={32} className="mx-auto mb-2" />No conversations yet. Parents and students write from the app (Tools → Messages).</div>
          ) : data.items.map((t) => (
            <button key={t.id} onClick={() => setOpen(t.id)} className={`block w-full border-b border-line p-3 text-left hover:bg-page dark:border-slate-800 dark:hover:bg-slate-800 ${open === t.id ? 'bg-brand/5' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <p className={`truncate text-sm ${t.unread ? 'font-black' : 'font-bold'}`}>{t.family.name} <span className="font-normal muted">· {t.student.name}</span></p>
                <span className="shrink-0 text-[10px] muted">{when(t.lastAt)}</span>
              </div>
              <p className="truncate text-xs font-semibold">{t.subject}</p>
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs muted">{t.lastMessage}</p>
                {t.unread > 0 && <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-kpi-red px-1 text-[10px] font-bold text-white">{t.unread}</span>}
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-[10px] font-bold uppercase text-brand">{t.office ? <><Buildings size={11} /> School office</> : `Teacher: ${t.with}`}</p>
            </button>
          ))}
        </div>
        <div className={`min-w-0 flex-1 flex-col ${open ? 'flex' : 'hidden lg:flex'}`}>
          {open ? <Conversation key={open} id={open} onBack={() => setOpen(null)} onRead={onRead} />
            : <div className="grid flex-1 place-items-center text-sm muted">Select a conversation</div>}
        </div>
      </div>
      {starting && <NewConversation onClose={() => setStarting(false)} onStarted={(id) => { setStarting(false); load(); setOpen(id); }} />}
    </div>
  );
}
