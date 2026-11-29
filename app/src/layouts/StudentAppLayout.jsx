import { NavLink, Outlet } from 'react-router-dom';
import { House, SquaresFour, Bell, GearSix } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { PortalProvider, usePortal } from '../pages/app/portal';
import { call } from '../lib/api';
import { applyTheme } from '../lib/theme';

const tabs = [
  { to: '/app', label: 'Home', icon: House, end: true },
  { to: '/app/tools', label: 'Tools', icon: SquaresFour, badge: 'messages' },
  { to: '/app/alerts', label: 'Alerts', icon: Bell, badge: 'notices' },
  { to: '/app/settings', label: 'Settings', icon: GearSix },
];

function BottomNav() {
  const { unread, msgUnread } = usePortal();
  const counts = { notices: unread, messages: msgUnread };
  return (
    <nav className="fixed bottom-0 z-30 grid w-full max-w-[430px] grid-cols-4 border-t border-line bg-white px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className="flex flex-col items-center gap-1">
          {({ isActive }) => (
            <>
              <span className={`relative grid h-9 w-11 place-items-center rounded-xl ${isActive ? 'bg-brand text-white' : 'text-slate-500'}`}>
                <t.icon size={22} weight={isActive ? 'fill' : 'regular'} />
                {t.badge && counts[t.badge] > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-kpi-red px-1 text-[9px] font-bold text-white">{counts[t.badge]}</span>
                )}
              </span>
              <span className={`text-[10px] font-bold uppercase ${isActive ? 'text-brand' : 'text-slate-500'}`}>{t.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/** Phone-width frame (centred on desktop) with the 4-item bottom nav. */
export default function StudentAppLayout() {
  useEffect(() => { call('GET', '/api/design').then((r) => r.ok && applyTheme(r.data)); }, []);
  return (
    <div className="flex min-h-full justify-center bg-slate-200">
      <div className="relative flex min-h-full w-full max-w-[430px] flex-col bg-[#F3F5FA] shadow-xl">
        <PortalProvider>
          <main className="flex-1 pb-24"><Outlet /></main>
          <BottomNav />
        </PortalProvider>
      </div>
    </div>
  );
}
