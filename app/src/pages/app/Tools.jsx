import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MagnifyingGlass, Bell, Wallet } from '@phosphor-icons/react';
import { tools } from '../../data/studentApp';
import { usePortal, Avatar, classOf } from './portal';

/** Tools: tile-grid design from the video. */
export default function Tools() {
  const { child, user } = usePortal();
  const [q, setQ] = useState('');
  const list = tools.filter((t) => t.label.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div>
      <header className="bg-gradient-to-b from-[#2563EB] to-[#1E4FD6] px-4 pb-14 pt-5 text-white">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-black">{user.role === 'parent' ? 'Tools' : 'Student Tools'}</h1>
          <div className="flex gap-2">
            <Link to="/app/tool/fees" className="grid h-9 w-9 place-items-center rounded-full bg-white/15" aria-label="Fees"><Wallet size={18} weight="fill" /></Link>
            <Link to="/app/alerts" className="grid h-9 w-9 place-items-center rounded-full bg-white/15" aria-label="Alerts"><Bell size={18} weight="fill" /></Link>
          </div>
        </div>
        {child && (
          <div className="mt-4 flex items-center gap-3">
            <Avatar kid={child} size={44} />
            <div><p className="font-black">{child.name}</p><p className="text-xs text-white/80">{classOf(child)} · {child.admissionNo}</p></div>
          </div>
        )}
        <label className="mt-4 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm text-slate-700">
          <MagnifyingGlass size={16} className="text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools" className="w-full bg-transparent outline-none placeholder:text-slate-400" />
        </label>
      </header>

      <div className="mx-3 -mt-8 rounded-[24px] bg-white p-4 shadow-card">
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No tools match “{q}”.</p>
        ) : (
          <div className="grid grid-cols-3 gap-x-3 gap-y-5">
            {list.map((t) => (
              <Link key={t.id} to={`/app/tool/${t.id}`} className="flex flex-col items-center gap-1.5 active:scale-95">
                <span className={`relative grid aspect-square w-full max-w-[84px] place-items-center rounded-[20px] text-white shadow-[0_6px_14px_rgba(0,0,0,.15)] ${t.live ? '' : 'opacity-60'}`}
                  style={{ background: `linear-gradient(145deg, ${t.color}, ${t.color}cc)` }}>
                  <t.icon size={34} weight="fill" />
                </span>
                <span className="text-center text-[11px] font-bold uppercase leading-tight text-slate-700">{t.label}</span>
              </Link>
            ))}
          </div>
        )}
        <p className="mt-4 text-center text-[11px] text-slate-400">Faded tools are coming soon.</p>
      </div>
    </div>
  );
}
