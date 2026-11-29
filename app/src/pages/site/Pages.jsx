import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CaretDown, MapPin, Phone, EnvelopeSimple, Clock, Image as ImageIcon, CalendarBlank } from '@phosphor-icons/react';
import { site } from '../../config/site';
import { brand } from '../../config/brand';
import OnlineApply from './OnlineApply';
import { LiveNews, LiveGallery } from './LiveContent';

// Inner pages: these use a shared
// banner + content layout, filled from config/site.js.

export function PageBanner({ title, subtitle }) {
  return (
    <section className="bg-brand-navy">
      <div className="mx-auto max-w-7xl px-4 py-14">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-gold">{site.schoolName || brand.schoolName}</p>
        <h1 className="mt-2 text-3xl font-black italic text-white md:text-5xl">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-white/80">{subtitle}</p>}
      </div>
    </section>
  );
}

export const Wrap = ({ children }) => <div className="mx-auto max-w-7xl px-4 py-12">{children}</div>;
export const Card = ({ children, className = '' }) => (
  <div className={`rounded-lg border border-line bg-white p-6 shadow-card ${className}`}>{children}</div>
);

export function About() {
  return (
    <>
      <PageBanner title="About Us" />
      <Wrap>
        <p className="max-w-3xl text-lg leading-relaxed text-slate-700">{site.about.intro}</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <Card><h3 className="font-black uppercase text-brand-navy">Our Mission</h3><p className="mt-2 text-slate-600">{site.about.mission}</p></Card>
          <Card><h3 className="font-black uppercase text-brand-navy">Our Vision</h3><p className="mt-2 text-slate-600">{site.about.vision}</p></Card>
        </div>
      </Wrap>
    </>
  );
}

export function Academics() {
  return (
    <>
      <PageBanner title="Academics" />
      <Wrap>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {site.academics.map((a) => (
            <Card key={a.level}>
              <p className="text-xs font-bold uppercase tracking-wide text-brand">{a.classes}</p>
              <h3 className="mt-1 text-lg font-black text-brand-navy">{a.level}</h3>
              <p className="mt-2 text-sm text-slate-600">{a.text}</p>
            </Card>
          ))}
        </div>
      </Wrap>
    </>
  );
}

export function Gallery() {
  if (site.schoolId) return <LiveGallery />;
  return (
    <>
      <PageBanner title="Gallery" />
      <Wrap>
        {site.gallery.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center text-slate-500">
            <ImageIcon size={40} />
            <p className="font-bold text-slate-700">No photos yet</p>
            <p className="text-sm">Add photos in config/site.js (gallery).</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {site.gallery.map((g) => (
              <figure key={g.src} className="overflow-hidden rounded-lg">
                <img src={g.src} alt={g.caption} className="aspect-square w-full object-cover transition hover:scale-105" />
                {g.caption && <figcaption className="mt-1 text-sm text-slate-600">{g.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}
      </Wrap>
    </>
  );
}

export function News() {
  if (site.schoolId) return <LiveNews />;
  return (
    <>
      <PageBanner title="News & Events" />
      <Wrap>
        <div className="grid gap-5 md:grid-cols-2">
          {site.news.map((n) => (
            <Card key={n.title}>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-brand">
                <CalendarBlank size={14} /> {new Date(n.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              <h3 className="mt-2 text-lg font-black text-brand-navy">{n.title}</h3>
              <p className="mt-2 text-slate-600">{n.text}</p>
            </Card>
          ))}
        </div>
      </Wrap>
    </>
  );
}

export function Admissions() {
  const a = site.admissions;
  return (
    <>
      <PageBanner title="Admissions" subtitle={a.status} />
      <Wrap>
        <p className="max-w-3xl text-lg text-slate-700">{a.text}</p>
        <ol className="mt-8 grid gap-4 md:grid-cols-4">
          {a.steps.map((s, i) => (
            <Card key={s}>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-sm font-black text-white">{i + 1}</span>
              <p className="mt-3 font-semibold text-brand-navy">{s}</p>
            </Card>
          ))}
        </ol>
        <div id="apply" className="mt-10"><OnlineApply /></div>
        <Link to="/site/contact" className="mt-6 inline-block rounded-md bg-brand px-5 py-3 text-xs font-bold uppercase tracking-wide text-white">Contact Admissions Office</Link>
      </Wrap>
    </>
  );
}

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <>
      <PageBanner title="FAQ" subtitle="Frequently asked questions" />
      <Wrap>
        <div className="mx-auto max-w-3xl space-y-3">
          {site.faq.map((f, i) => (
            <div key={f.q} className="rounded-lg border border-line bg-white shadow-card">
              <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 p-4 text-left font-bold text-brand-navy">
                {f.q}
                <CaretDown size={16} className={`shrink-0 transition-transform ${open === i ? 'rotate-180' : ''}`} />
              </button>
              {open === i && <p className="px-4 pb-4 text-slate-600">{f.a}</p>}
            </div>
          ))}
        </div>
      </Wrap>
    </>
  );
}

export function Contact() {
  const c = site.contact;
  const rows = [
    [MapPin, 'Address', c.address],
    [Phone, 'Phone', c.phone],
    [EnvelopeSimple, 'Email', c.email],
    [Clock, 'Office Hours', c.hours],
  ];
  return (
    <>
      <PageBanner title="Contact Us" />
      <Wrap>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map(([I, label, value]) => (
            <Card key={label}>
              <I size={28} weight="fill" className="text-brand" />
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-1 font-semibold text-brand-navy">{value}</p>
            </Card>
          ))}
        </div>
        {c.mapUrl && <iframe title="Map" src={c.mapUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="mt-8 h-80 w-full rounded-lg border border-line" />}
      </Wrap>
    </>
  );
}
