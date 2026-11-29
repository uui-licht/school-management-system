import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, SpinnerGap, X, Trash, Images, UploadSimple, ArrowLeft, Star, Globe, PencilSimple } from '@phosphor-icons/react';
import { websiteApi, resizeImage } from '../../../lib/websiteApi';
import { PageHead, btn, inputCls, fmtDate } from '../students/common';

function AlbumForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    const r = f.id ? await websiteApi.updateAlbum(f.id, f) : await websiteApi.addAlbum(f);
    if (!r.ok) return setError(r.data.error);
    onSaved(r.data);
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-label="Album">
      <form onSubmit={save} className="card w-full max-w-md space-y-3 p-5">
        <div className="flex items-center justify-between"><h3 className="font-black">{f.id ? 'Edit album' : 'New album'}</h3><button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Album name</span><input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Sports Day 2026" className={inputCls} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Description (optional)</span><textarea rows={2} value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} className={`${inputCls} resize-y`} /></label>
        <label className="block"><span className="mb-1 block text-xs font-bold uppercase">Date (optional)</span><input type="date" value={f.eventDate || ''} onChange={(e) => setF({ ...f, eventDate: e.target.value })} className={inputCls} /></label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> Show on the website</label>
        {error && <p className="text-sm font-semibold text-kpi-red">{error}</p>}
        <button className={`${btn.primary} w-full justify-center`}>Save</button>
      </form>
    </div>
  );
}

function AlbumView({ id, onBack, onChanged }) {
  const [a, setA] = useState(null);
  const [progress, setProgress] = useState(null);
  const [msg, setMsg] = useState(null);
  const [editing, setEditing] = useState(false);
  const input = useRef(null);
  const load = useCallback(() => websiteApi.album(id).then((r) => (r.ok ? setA(r.data) : setMsg({ ok: false, text: r.data.error }))), [id]);
  useEffect(() => { load(); }, [load]);

  async function upload(e) {
    const files = [...(e.target.files || [])]; e.target.value = '';
    if (!files.length) return;
    const errors = [];
    for (let i = 0; i < files.length; i++) {
      setProgress(`Uploading ${i + 1} of ${files.length}…`);
      try {
        const img = await resizeImage(files[i]);
        const r = await websiteApi.addPhoto(id, img);
        if (!r.ok) errors.push(`${files[i].name}: ${r.data.error}`);
      } catch (err) { errors.push(err.message); }
    }
    setProgress(null);
    setMsg(errors.length ? { ok: false, text: errors.join(' ') } : { ok: true, text: `Added ${files.length} photo${files.length > 1 ? 's' : ''}.` });
    load(); onChanged();
  }
  async function caption(p) {
    const c = window.prompt('Caption for this photo:', p.caption || '');
    if (c === null) return;
    await websiteApi.captionPhoto(p.id, c); load();
  }
  async function del(p) {
    if (!window.confirm('Delete this photo from the album and website?')) return;
    await websiteApi.removePhoto(p.id); load(); onChanged();
  }
  async function makeCover(p) {
    await websiteApi.updateAlbum(a.id, { title: a.title, description: a.description, eventDate: a.eventDate, published: a.published, coverId: p.id });
    load(); onChanged();
  }
  async function togglePublish() {
    await websiteApi.updateAlbum(a.id, { title: a.title, description: a.description, eventDate: a.eventDate, published: !a.published, coverId: a.coverId });
    load(); onChanged();
  }
  async function removeAlbum() {
    if (!window.confirm(`Delete the album "${a.title}" and all ${a.items.length} photos? This cannot be undone.`)) return;
    await websiteApi.removeAlbum(a.id); onChanged(); onBack();
  }
  if (!a) return <SpinnerGap size={22} className="animate-spin text-brand" />;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <button onClick={onBack} className="mb-1 flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={14} /> All albums</button>
          <h2 className="text-xl font-black">{a.title}</h2>
          <p className="text-sm muted">{[a.eventDate && fmtDate(a.eventDate), `${a.items.length} photos`, a.published ? 'on the website' : 'hidden from the website'].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setEditing(true)} className={btn.ghost}><PencilSimple size={16} /> Edit</button>
          <button onClick={togglePublish} className={btn.ghost}><Globe size={16} /> {a.published ? 'Hide from website' : 'Show on website'}</button>
          <button onClick={removeAlbum} className={btn.danger}><Trash size={16} /> Delete album</button>
          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={upload} className="hidden" />
          <button disabled={!!progress} onClick={() => input.current?.click()} className={btn.primary}>{progress ? <SpinnerGap size={16} className="animate-spin" /> : <UploadSimple size={16} />} {progress || 'Add photos'}</button>
        </div>
      </div>
      <p className="mb-3 text-xs muted">Photos are resized for the web and camera location data is removed. Only publish photos of students whose parents have agreed.</p>
      {msg && <p className={`mb-3 text-sm font-semibold ${msg.ok ? 'text-kpi-green' : 'text-kpi-red'}`}>{msg.text}</p>}
      {a.items.length === 0 ? <div className="card p-10 text-center text-sm muted">No photos yet. Click "Add photos" (you can pick many at once).</div> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {a.items.map((p) => (
            <figure key={p.id} className="card group relative overflow-hidden">
              <img src={p.src} alt={p.caption || ''} className="aspect-square w-full object-cover" />
              {a.coverId === p.id && <span className="absolute left-2 top-2 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">Cover</span>}
              <figcaption className="flex items-center gap-1 p-2">
                <span className="min-w-0 flex-1 truncate text-xs">{p.caption || <span className="muted">No caption</span>}</span>
                <button onClick={() => caption(p)} className="rounded p-1 hover:bg-page dark:hover:bg-slate-800" aria-label="Edit caption"><PencilSimple size={14} /></button>
                <button onClick={() => makeCover(p)} className="rounded p-1 hover:bg-page dark:hover:bg-slate-800" aria-label="Use as album cover"><Star size={14} /></button>
                <button onClick={() => del(p)} className="rounded p-1 text-kpi-red hover:bg-page dark:hover:bg-slate-800" aria-label="Delete photo"><Trash size={14} /></button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {editing && <AlbumForm initial={a} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); onChanged(); }} />}
    </div>
  );
}

/** My Website → Photo Gallery: albums of photos shown on the website's Gallery page. */
export default function PhotoGallery() {
  const [albums, setAlbums] = useState(null);
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => websiteApi.albums().then((r) => setAlbums(r.ok ? r.data : [])), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div>
      <PageHead group="My Website" title="Photo Gallery">
        <a href="/site/gallery" target="_blank" rel="noopener" className={btn.ghost}><Globe size={16} /> View on website</a>
        {!open && <button onClick={() => setCreating(true)} className={btn.primary}><Plus size={16} /> New album</button>}
      </PageHead>
      {open ? <AlbumView id={open} onBack={() => setOpen(null)} onChanged={load} /> : !albums ? <SpinnerGap size={22} className="animate-spin text-brand" /> : albums.length === 0 ? (
        <div className="card p-10 text-center text-sm muted"><Images size={36} className="mx-auto mb-2" />No albums yet. Create one per event (Sports Day, Annual Function…) and add photos.</div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {albums.map((a) => (
            <button key={a.id} onClick={() => setOpen(a.id)} className="card overflow-hidden text-left">
              {a.cover ? <img src={a.cover} alt="" className="aspect-[4/3] w-full object-cover" /> : <div className="grid aspect-[4/3] place-items-center bg-page text-slate-300 dark:bg-slate-800"><Images size={36} /></div>}
              <div className="p-3">
                <p className="truncate font-black">{a.title}</p>
                <p className="text-xs muted">{a.photos} photo{a.photos === 1 ? '' : 's'} · {a.published ? 'on website' : 'hidden'}</p>
              </div>
            </button>
          ))}
        </div>
      )}
      {creating && <AlbumForm initial={{ title: '', description: '', eventDate: '', published: true }} onClose={() => setCreating(false)} onSaved={(a) => { setCreating(false); load(); setOpen(a.id); }} />}
    </div>
  );
}
