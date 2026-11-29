import { useEffect, useRef, useState } from 'react';
import { Plus, SpinnerGap, X, PencilSimple, Trash, Image as ImageIcon, Globe, FloppyDisk } from '@phosphor-icons/react';
import { websiteApi, POST_CATEGORIES, resizeImage } from '../../../lib/websiteApi';
import { localToday } from '../../../lib/financeApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

const blank = { title: '', category: 'news', summary: '', body: '', eventDate: '', status: 'draft', publishedOn: localToday(), cover: null };

function PostEditor({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [preview, setPreview] = useState(initial.coverUrl || null);
  const [newCover, setNewCover] = useState(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function pick(e) {
    const x = e.target.files?.[0]; e.target.value = '';
    if (!x) return;
    try { const d = await resizeImage(x); setNewCover(d); setPreview(d); setRemoveCover(false); } catch (err) { setError(err.message); }
  }
  async function save(status) {
    setBusy(true); setError('');
    const body = { ...f, status, eventDate: f.category === 'event' ? f.eventDate || null : null, ...(newCover && { cover: newCover }), ...(removeCover && { removeCover: true }) };
    delete body.coverUrl;
    const r = f.id ? await websiteApi.updatePost(f.id, body) : await websiteApi.addPost(body);
    setBusy(false);
    if (!r.ok) return setError(r.data.error);
    onSaved(r.data);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Post">
      <div className="card w-full max-w-2xl space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit post' : 'New post'}</h3><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="flex rounded-lg bg-page p-1 dark:bg-slate-800">
          {Object.entries(POST_CATEGORIES).map(([k, v]) => (
            <button key={k} type="button" onClick={() => setF({ ...f, category: k })} className={`flex-1 rounded-md py-1.5 text-sm font-bold ${f.category === k ? 'bg-white text-brand shadow-card dark:bg-slate-900' : 'muted'}`}>{v}</button>
          ))}
        </div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Title</span><input value={f.title} onChange={set('title')} className={inputCls} placeholder="e.g. Annual Sports Day 2026" /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Short summary (shown on the list)</span><input value={f.summary || ''} onChange={set('summary')} className={inputCls} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Full text</span>
          <textarea rows={8} value={f.body} onChange={set('body')} className={`${inputCls} resize-y`} placeholder="Write the post. Leave an empty line between paragraphs." /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          {f.category === 'event' && <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Event date</span><input type="date" value={f.eventDate || ''} onChange={set('eventDate')} className={inputCls} /></label>}
          <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Publish date</span><input type="date" value={f.publishedOn || ''} onChange={set('publishedOn')} className={inputCls} />
            <span className="mt-1 block text-xs muted">A future date keeps it hidden until that day.</span></label>
        </div>
        <div>
          <span className="mb-1 block text-xs font-bold uppercase">Cover image (optional)</span>
          <div className="flex items-center gap-3">
            {preview ? <img src={preview} alt="" className="h-20 w-32 rounded-lg object-cover" /> : <div className="grid h-20 w-32 place-items-center rounded-lg bg-page text-slate-400 dark:bg-slate-800"><ImageIcon size={28} /></div>}
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" />
            <button type="button" onClick={() => file.current?.click()} className={btn.ghost}>Choose image</button>
            {preview && <button type="button" onClick={() => { setPreview(null); setNewCover(null); setRemoveCover(true); }} className={`${btn.ghost} text-kpi-red`}>Remove</button>}
          </div>
        </div>
        <p className="text-xs muted">Website posts are public. Only use photos of students whose parents have agreed.</p>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button disabled={busy} onClick={() => save('draft')} className={btn.ghost}><FloppyDisk size={16} /> Save as draft</button>
          <button disabled={busy} onClick={() => save('published')} className={btn.primary}><Globe size={16} /> Publish</button>
        </div>
      </div>
    </div>
  );
}

/** My Website → Blogs & News. */
export default function BlogsNews() {
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = () => websiteApi.posts().then((r) => (r.ok ? setList(r.data) : setMsg({ ok: false, text: r.data.error })));
  useEffect(() => { load(); }, []);
  async function remove(p) {
    if (!window.confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
    const r = await websiteApi.removePost(p.id);
    if (r.ok) { load(); setMsg({ ok: true, text: 'Deleted.' }); } else setMsg({ ok: false, text: r.data.error });
  }
  const today = localToday();
  return (
    <div>
      <PageHead group="My Website" title="Blogs & News">
        <a href="/site/news" target="_blank" rel="noopener" className={btn.ghost}><Globe size={16} /> View on website</a>
        <button onClick={() => setEditing(blank)} className={btn.primary}><Plus size={16} /> New post</button>
      </PageHead>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {!list ? <SpinnerGap size={22} className="animate-spin text-brand" /> : list.length === 0 ? (
        <div className="card p-10 text-center text-sm muted">No posts yet. Share school news, upcoming events or a blog post; published posts appear on the website's News & Events page.</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => {
            const scheduled = p.status === 'published' && p.publishedOn > today;
            return (
              <div key={p.id} className="card flex flex-col overflow-hidden">
                {p.cover ? <img src={p.cover} alt="" className="h-36 w-full object-cover" /> : <div className="grid h-36 place-items-center bg-page text-slate-300 dark:bg-slate-800"><ImageIcon size={36} /></div>}
                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase">
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-brand">{POST_CATEGORIES[p.category]}</span>
                    <span className={`rounded-full px-2 py-0.5 ${p.status === 'draft' ? 'bg-slate-100 text-slate-500' : scheduled ? 'bg-[#FFF3D6] text-[#B7791F]' : 'bg-[#DFF5E6] text-kpi-green'}`}>
                      {p.status === 'draft' ? 'Draft' : scheduled ? `Scheduled ${fmtDate(p.publishedOn)}` : 'Published'}</span>
                  </div>
                  <p className="font-black">{p.title}</p>
                  <p className="line-clamp-2 text-sm muted">{p.summary || p.body}</p>
                  <p className="mt-auto pt-2 text-xs muted">{p.publishedOn ? fmtDate(p.publishedOn) : 'Not published'}{p.author ? ` · ${p.author}` : ''}{p.eventDate ? ` · event ${fmtDate(p.eventDate)}` : ''}</p>
                  <div className="mt-2 flex gap-1">
                    <button onClick={() => setEditing({ ...p, coverUrl: p.cover, cover: null })} className={`${btn.ghost} px-3 py-1 text-xs`}><PencilSimple size={14} /> Edit</button>
                    <button onClick={() => remove(p)} className={`${btn.ghost} px-3 py-1 text-xs text-kpi-red`}><Trash size={14} /> Delete</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {editing && <PostEditor initial={editing} onClose={() => setEditing(null)} onSaved={(p) => { setEditing(null); load(); setMsg({ ok: true, text: p.status === 'published' ? `"${p.title}" is published.` : `"${p.title}" saved as draft.` }); }} />}
    </div>
  );
}
