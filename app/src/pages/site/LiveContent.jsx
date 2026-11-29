import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarBlank, Image as ImageIcon, SpinnerGap, ArrowLeft, X, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { site } from '../../config/site';
import { siteApi, POST_CATEGORIES } from '../../lib/websiteApi';
import { PageBanner, Wrap, Card } from './Pages';

const longDate = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const Loading = () => <div className="grid h-40 place-items-center text-brand"><SpinnerGap size={26} className="animate-spin" /></div>;

/** News & Events list from Blogs & News (published posts). */
export function LiveNews() {
  const [list, setList] = useState(null);
  const [cat, setCat] = useState('');
  useEffect(() => { setList(null); siteApi.posts(site.schoolId, cat).then((r) => setList(r.ok ? r.data : [])); }, [cat]);
  return (
    <>
      <PageBanner title="News & Events" />
      <Wrap>
        <div className="mb-6 flex flex-wrap gap-2">
          {[['', 'All'], ...Object.entries(POST_CATEGORIES)].map(([k, v]) => (
            <button key={k || 'all'} onClick={() => setCat(k)} className={`rounded-full px-4 py-1.5 text-sm font-bold ${cat === k ? 'bg-brand text-white' : 'bg-white text-brand-navy shadow-card'}`}>{v}</button>
          ))}
        </div>
        {!list ? <Loading /> : list.length === 0 ? <p className="py-16 text-center text-slate-500">No news yet. Please check back soon.</p> : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {list.map((p) => (
              <Link key={p.id} to={`/site/news/${p.id}`} className="group overflow-hidden rounded-lg border border-line bg-white shadow-card">
                {p.cover ? <img src={p.cover} alt="" className="h-48 w-full object-cover transition group-hover:scale-105" /> : <div className="h-2 bg-brand" />}
                <div className="p-5">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-brand">
                    <CalendarBlank size={14} /> {longDate(p.eventDate || p.publishedOn)} · {POST_CATEGORIES[p.category]}
                  </p>
                  <h3 className="mt-2 text-lg font-black text-brand-navy group-hover:text-brand">{p.title}</h3>
                  {p.summary && <p className="mt-2 text-slate-600">{p.summary}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </Wrap>
    </>
  );
}

/** One post. */
export function NewsPost() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { siteApi.post(site.schoolId, id).then((r) => (r.ok ? setP(r.data) : setError(r.data.error))); }, [id]);
  return (
    <>
      <PageBanner title={p?.title || 'News & Events'} subtitle={p ? `${POST_CATEGORIES[p.category]} · ${longDate(p.publishedOn)}` : ''} />
      <Wrap>
        <Link to="/site/news" className="mb-6 inline-flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={14} /> All news</Link>
        {error ? <p className="text-slate-500">{error}</p> : !p ? <Loading /> : (
          <article className="mx-auto max-w-3xl">
            {p.cover && <img src={p.cover} alt="" className="mb-6 max-h-[420px] w-full rounded-lg object-cover" />}
            {p.eventDate && <p className="mb-4 flex items-center gap-1.5 font-bold text-brand"><CalendarBlank size={16} /> Event date: {longDate(p.eventDate)}</p>}
            {p.body.split(/\n\s*\n/).map((para, i) => <p key={i} className="mb-4 whitespace-pre-line text-lg leading-relaxed text-slate-700">{para}</p>)}
          </article>
        )}
      </Wrap>
    </>
  );
}

/** Gallery: published albums. */
export function LiveGallery() {
  const [albums, setAlbums] = useState(null);
  useEffect(() => { siteApi.albums(site.schoolId).then((r) => setAlbums(r.ok ? r.data : [])); }, []);
  return (
    <>
      <PageBanner title="Gallery" />
      <Wrap>
        {!albums ? <Loading /> : albums.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center text-slate-500"><ImageIcon size={40} /><p className="font-bold text-slate-700">No photos yet</p></div>
        ) : (
          <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4">
            {albums.map((a) => (
              <Link key={a.id} to={`/site/gallery/${a.id}`} className="group overflow-hidden rounded-lg bg-white shadow-card">
                <img src={a.cover} alt="" className="aspect-[4/3] w-full object-cover transition group-hover:scale-105" />
                <div className="p-3"><p className="font-black text-brand-navy">{a.title}</p><p className="text-xs text-slate-500">{a.photos} photos{a.eventDate ? ` · ${longDate(a.eventDate)}` : ''}</p></div>
              </Link>
            ))}
          </div>
        )}
      </Wrap>
    </>
  );
}

/** One album with a full-screen photo viewer. */
export function AlbumPage() {
  const { id } = useParams();
  const [a, setA] = useState(null);
  const [error, setError] = useState('');
  const [view, setView] = useState(null);
  useEffect(() => { siteApi.album(site.schoolId, id).then((r) => (r.ok ? setA(r.data) : setError(r.data.error))); }, [id]);
  useEffect(() => {
    if (view === null) return undefined;
    const key = (e) => {
      if (e.key === 'Escape') setView(null);
      if (e.key === 'ArrowRight') setView((v) => Math.min(v + 1, a.items.length - 1));
      if (e.key === 'ArrowLeft') setView((v) => Math.max(v - 1, 0));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [view, a]);
  const cur = a && view !== null ? a.items[view] : null;
  return (
    <>
      <PageBanner title={a?.title || 'Gallery'} subtitle={a?.description || ''} />
      <Wrap>
        <Link to="/site/gallery" className="mb-6 inline-flex items-center gap-1 text-sm font-bold text-brand"><ArrowLeft size={14} /> All albums</Link>
        {error ? <p className="text-slate-500">{error}</p> : !a ? <Loading /> : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {a.items.map((p, i) => (
              <button key={p.id} onClick={() => setView(i)} className="overflow-hidden rounded-lg">
                <img src={p.src} alt={p.caption || ''} loading="lazy" className="aspect-square w-full object-cover transition hover:scale-105" />
              </button>
            ))}
          </div>
        )}
      </Wrap>
      {cur && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" role="dialog" aria-label="Photo viewer">
          <button onClick={() => setView(null)} className="absolute right-4 top-4 text-white" aria-label="Close"><X size={28} /></button>
          {view > 0 && <button onClick={() => setView(view - 1)} className="absolute left-2 text-white md:left-6" aria-label="Previous photo"><CaretLeft size={36} /></button>}
          <figure className="max-h-full max-w-5xl text-center">
            <img src={cur.src} alt={cur.caption || ''} className="max-h-[80vh] max-w-full rounded object-contain" />
            <figcaption className="mt-3 text-white/90">{cur.caption} <span className="text-white/50">({view + 1} / {a.items.length})</span></figcaption>
          </figure>
          {view < a.items.length - 1 && <button onClick={() => setView(view + 1)} className="absolute right-2 text-white md:right-6" aria-label="Next photo"><CaretRight size={36} /></button>}
        </div>
      )}
    </>
  );
}
