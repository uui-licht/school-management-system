import { Link } from 'react-router-dom';
import { CaretRight, GraduationCap, BookOpenText, Trophy, Users, Medal, Flask, Bus, Heart } from '@phosphor-icons/react';
import { site } from '../../config/site';

export const featureIcons = { GraduationCap, BookOpenText, Trophy, Users, Medal, Flask, Bus, Heart };

export default function Home() {
  return (
    <>
      {/* Hero: dark navy overlay on the left, photo on the right (IMG-2) */}
      <section className="relative overflow-hidden bg-brand-navy">
        {site.heroImage && (
          <img src={site.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-brand-navy via-brand-navy/85 to-brand-navy/10" />
        {!site.heroImage && (
          <div className="absolute inset-0 opacity-30" style={{ background: 'radial-gradient(60% 80% at 80% 40%, #1F4FD6 0%, transparent 70%)' }} />
        )}
        <div className="relative mx-auto flex min-h-[560px] max-w-7xl flex-col justify-center px-4 pb-40 pt-16 md:min-h-[620px]">
          <h1 className="max-w-xl text-4xl font-black italic leading-[1.05] text-white md:text-6xl">{site.heroTitle}</h1>
          <p className="mt-4 max-w-md text-lg italic text-white/90">{site.heroSubtitle}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/site/about" className="rounded-md bg-brand px-5 py-3 text-xs font-bold uppercase tracking-wide text-white hover:bg-brand-light">
              About Our School
            </Link>
            <Link to="/site/academics" className="flex items-center gap-1 rounded-md border border-white/80 px-5 py-3 text-xs font-bold uppercase tracking-wide text-white hover:bg-white/10">
              Explore More <CaretRight size={14} weight="bold" />
            </Link>
          </div>
        </div>
      </section>

      {/* Three feature cards overlapping the hero */}
      <section className="relative z-10 mx-auto -mt-28 max-w-7xl px-4 pb-16">
        <div className="grid gap-5 md:grid-cols-3">
          {site.features.map((f) => {
            const I = featureIcons[f.icon] || GraduationCap;
            return (
              <article key={f.title} className="rounded-lg bg-white p-6 shadow-[0_10px_30px_rgba(11,27,63,.15)]">
                <h3 className="flex items-center gap-3 text-sm font-black uppercase tracking-wide text-brand-navy">
                  <I size={30} weight="fill" className="text-brand" /> {f.title}
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{f.text}</p>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
