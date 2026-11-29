import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ChatCircleDots } from '@phosphor-icons/react';
import Sidebar from '../components/erp/Sidebar';
import Topbar from '../components/erp/Topbar';
import { call } from '../lib/api';
import { applyTheme, currentTheme } from '../lib/theme';

export default function ErpLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState(currentTheme());
  useEffect(() => {
    call('GET', '/api/design').then((r) => r.ok && setTheme(applyTheme(r.data)));
    const h = () => setTheme(currentTheme());
    window.addEventListener('theme-changed', h);
    return () => window.removeEventListener('theme-changed', h);
  }, []);
  const toggle = () => (window.innerWidth < 1024 ? setMobileOpen((v) => !v) : setCollapsed((v) => !v));

  return (
    <div className="flex h-full overflow-hidden">
      {/* desktop sidebar */}
      <div className="hidden lg:block">
        <Sidebar collapsed={collapsed} logo={theme.logo} />
      </div>
      {/* mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <Sidebar collapsed={false} logo={theme.logo} onNavigate={() => setMobileOpen(false)} />
          <button aria-label="Close menu" className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onToggleSidebar={toggle} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
      {/* floating chat button */}
      <button title="Support chat" className="fixed bottom-5 right-5 z-30 grid h-12 w-12 place-items-center rounded-full bg-brand text-white shadow-lg hover:bg-brand-dark">
        <ChatCircleDots size={24} weight="fill" />
        <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-kpi-red" />
      </button>
    </div>
  );
}
