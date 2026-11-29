import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { SignIn, List, X, GraduationCap, MapPin, Phone, EnvelopeSimple, WhatsappLogo } from '@phosphor-icons/react';
import { brand } from '../config/brand';
import { site, applyLiveContent } from '../config/site';
import { call, getSchool } from '../lib/api';
import { applyTheme, currentTheme } from '../lib/theme';

export const siteNav = [
  { to: '/site', label: 'Home', end: true },
  { to: '/site/about', label: 'About Us' },
  { to: '/site/academics', label: 'Academics' },
  { to: '/site/gallery', label: 'Gallery' },
  { to: '/site/news', label: 'News & Events' },
  { to: '/site/admissions', label: 'Admissions' },
  { to: '/site/faq', label: 'FAQ' },
  { to: '/site/contact', label: 'Contact Us' },
];

export function SchoolLogo({ light = false }) {
  return (
    <Link to="/site" className="flex items-center gap-2">
      {site.logo || currentTheme().logo || brand.logoUrl ? (
        <img src={site.logo || currentTheme().logo || brand.logoUrl} alt="" className="h-10 w-10 object-contain" />
      ) : (
        <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-brand-gold bg-brand-navy text-brand-gold">
          <GraduationCap size={22} weight="fill" />
        </span>
      )}
      <span className={`text-lg font-black italic uppercase tracking-tight ${light ? 'text-white' : 'text-brand-navy'}`}>
        {site.schoolName || brand.schoolName}
      </span>
    </Link>
  );
}

export default function SiteLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  // Load the school's saved website content (Website Editor) before showing the pages.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    getSchool().then((s) => {
      site.schoolId = s.ok ? s.data.school?.schoolId || null : null;
      if (!site.schoolId) { setReady(true); return; } // not set up yet: show the sample content
      return Promise.all([call('GET', `/api/site/${site.schoolId}/content`), call('GET', `/api/design/public/${site.schoolId}`)]).then(([r, d]) => {
        if (d.ok) applyTheme(d.data);
        if (r.ok) applyLiveContent(r.data);
        setReady(true);
      });
    });
  }, []);
  useEffect(() => { document.title = site.schoolName || brand.schoolName; }, [ready]);
  if (!ready) return <div className="grid min-h-screen place-items-center bg-white"><span className="h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" /></div>;

  return (
    <div className="min-h-full bg-white text-slate-800">
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
          <SchoolLogo />
          <nav className="ml-auto hidden items-center gap-1 lg:flex">
            {siteNav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-[13px] font-semibold ${isActive ? 'text-brand' : 'text-slate-700 hover:text-brand'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <Link
            to="/"
            className="ml-auto hidden items-center gap-2 rounded-md bg-brand px-4 py-2 text-xs font-bold uppercase tracking-wide text-white hover:bg-brand-dark sm:flex lg:ml-2"
          >
            <SignIn size={16} weight="bold" /> Access Portal
          </Link>
          <button className="ml-auto rounded-md p-2 lg:hidden sm:ml-0" onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X size={22} /> : <List size={22} />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-line px-4 py-2 lg:hidden">
            {siteNav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `block rounded-md px-3 py-2.5 text-sm font-semibold ${isActive ? 'bg-brand/10 text-brand' : ''}`}>
                {n.label}
              </NavLink>
            ))}
            <Link to="/" className="mt-2 flex items-center justify-center gap-2 rounded-md bg-brand px-4 py-2.5 text-sm font-bold uppercase text-white">
              <SignIn size={16} weight="bold" /> Access Portal
            </Link>
          </nav>
        )}
      </header>

      <Outlet />

      <footer className="bg-brand-navy text-white/80">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-3">
          <div>
            <SchoolLogo light />
            <p className="mt-3 text-sm">{site.heroSubtitle}</p>
          </div>
          <div>
            <h4 className="mb-3 font-bold text-white">Quick Links</h4>
            <ul className="grid grid-cols-2 gap-1.5 text-sm">
              {siteNav.map((n) => <li key={n.to}><Link to={n.to} className="hover:text-white">{n.label}</Link></li>)}
            </ul>
          </div>
          <div>
            <h4 className="mb-3 font-bold text-white">Contact</h4>
            <ul className="space-y-2 text-sm">
              <li className="flex gap-2"><MapPin size={18} className="shrink-0" />{site.contact.address}</li>
              <li className="flex gap-2"><Phone size={18} className="shrink-0" />{site.contact.phone}</li>
              <li className="flex gap-2"><EnvelopeSimple size={18} className="shrink-0" />{site.contact.email}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs">
          © {new Date().getFullYear()} {site.schoolName || brand.schoolName}. All rights reserved.
        </div>
      </footer>

      {site.whatsapp && (
        <a
          href={`https://wa.me/${site.whatsapp}`}
          target="_blank"
          rel="noreferrer"
          title="Chat on WhatsApp"
          className="fixed bottom-5 right-5 z-40 grid h-12 w-12 place-items-center rounded-full bg-[#25D366] text-white shadow-lg"
        >
          <WhatsappLogo size={26} weight="fill" />
        </a>
      )}
    </div>
  );
}
