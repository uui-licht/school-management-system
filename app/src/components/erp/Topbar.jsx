import { useEffect, useState } from 'react';
import { List, MagnifyingGlass, Moon, Sun, CornersOut, CornersIn, Bell, ChatCircleDots, CaretDown } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { useCurrentSchool } from '../../config/brand';
import { messagesApi } from '../../lib/api';

function IconBtn({ title, onClick, children, badge }) {
  return (
    <button title={title} onClick={onClick} className="relative grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
      {children}
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-kpi-red px-1 text-[9px] font-bold text-white">{badge}</span>
      ) : null}
    </button>
  );
}

export default function Topbar({ onToggleSidebar }) {
  const me = useCurrentSchool();
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('theme') === 'dark'; } catch { return false; }
  });
  const [full, setFull] = useState(false);
  // Unread messages from parents/students: checked every minute and whenever a conversation is read.
  const [msgUnread, setMsgUnread] = useState(0);
  useEffect(() => {
    const check = () => messagesApi.unread().then((r) => r.ok && setMsgUnread(r.data.unread));
    check();
    const t = setInterval(check, 60000);
    window.addEventListener('messages-read', check);
    return () => { clearInterval(t); window.removeEventListener('messages-read', check); };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
  }, [dark]);

  useEffect(() => {
    const h = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
      <IconBtn title="Toggle menu" onClick={onToggleSidebar}><List size={20} /></IconBtn>
      <div className="flex-1" />
      <label className="hidden items-center gap-2 rounded-full border border-line bg-page px-3 py-1.5 text-sm md:flex dark:border-slate-700 dark:bg-slate-800">
        <MagnifyingGlass size={16} className="muted" />
        <input placeholder="Search..." className="w-48 bg-transparent outline-none placeholder:text-slate-400" />
      </label>
      <IconBtn title={dark ? 'Light mode' : 'Dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19} /> : <Moon size={19} />}</IconBtn>
      <IconBtn title="Fullscreen" onClick={toggleFull}>{full ? <CornersIn size={19} /> : <CornersOut size={19} />}</IconBtn>
      <Link to="/erp/messages" title="Messages" className="relative grid h-9 w-9 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
        <ChatCircleDots size={19} />
        {msgUnread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-kpi-red px-1 text-[9px] font-bold text-white">{msgUnread}</span>}
      </Link>
      <IconBtn title="Notifications" badge={3}><Bell size={19} /></IconBtn>
      <Link to="/erp/account" title="My account" className="ml-1 flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100 dark:hover:bg-slate-800">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-xs font-black text-white">{me.initials}</span>
        <span className="hidden text-sm font-semibold sm:block">{me.userName}</span>
        <CaretDown size={12} />
      </Link>
    </header>
  );
}
