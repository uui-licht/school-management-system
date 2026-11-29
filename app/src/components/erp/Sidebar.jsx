import { useState } from 'react';
import { NavLink, useLocation, useParams } from 'react-router-dom';
import { CaretRight, GraduationCap, SignOut } from '@phosphor-icons/react';
import { menu, menuFor } from '../../data/menu';
import { brand, useCurrentSchool } from '../../config/brand';
import { signOut, getSession } from '../../lib/api';

function groupOf(id) {
  return menu.find((m) => m.children?.some((c) => c.id === id))?.id;
}

export default function Sidebar({ collapsed, onNavigate, logo }) {
  const params = useParams();
  const { pathname } = useLocation();
  // Detail pages (e.g. /erp/students/12) belong to their module's menu item.
  const moduleId = params.moduleId
    ?? (pathname.startsWith('/erp/students/') ? 'students_directory'
      : pathname.startsWith('/erp/staff/') ? 'hr_staff'
        : pathname.startsWith('/erp/classes/') ? 'classes_all'
          : pathname.startsWith('/erp/exams/') ? 'academics_exams'
            : pathname.startsWith('/erp/certificates/') ? 'cert_slc' : 'dashboard');
  const me = useCurrentSchool();
  const visibleMenu = menuFor(getSession()); // only sections this user may open
  const [open, setOpen] = useState(() => groupOf(moduleId) ?? null);

  return (
    <aside
      className={`flex h-full flex-col bg-brand text-white transition-[width] duration-200 ${collapsed ? 'w-[72px]' : 'w-[240px]'}`}
    >
      {/* Logo */}
      <div className="flex h-14 shrink-0 items-center gap-2 px-4">
        {logo ? (
          <img src={logo} alt="" className="h-8 w-8 shrink-0 rounded bg-white object-contain" />
        ) : (
          <GraduationCap size={28} weight="fill" className="shrink-0" />
        )}
        {!collapsed && <span className="truncate text-base font-black leading-tight tracking-tight">{me.schoolName}</span>}
      </div>

      {/* Profile block */}
      <div className={`mx-3 mb-3 flex items-center gap-3 rounded-xl bg-white/10 p-2.5 ${collapsed ? 'justify-center' : ''}`}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-sm font-black text-brand">
          {me.initials}
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{me.userName}</p>
            <p className="truncate text-[11px] capitalize text-white/70">{getSession()?.role || ''}</p>
          </div>
        )}
      </div>

      {/* Menu */}
      <nav className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {visibleMenu.map((m) => {
          const MIcon = m.icon;
          const isGroupActive = m.id === moduleId || m.children?.some((c) => c.id === moduleId);
          if (!m.children) {
            return (
              <NavLink
                key={m.id}
                to={m.id === 'dashboard' ? '/erp' : `/erp/${m.id}`}
                end
                onClick={onNavigate}
                title={m.label}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  isGroupActive ? 'bg-brand-light font-bold' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                <MIcon size={20} />
                {!collapsed && <span className="truncate">{m.label}</span>}
              </NavLink>
            );
          }
          const isOpen = open === m.id && !collapsed;
          return (
            <div key={m.id}>
              <button
                onClick={() => setOpen(isOpen ? null : m.id)}
                title={m.label}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  isGroupActive ? 'bg-white/15 font-bold' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                <MIcon size={20} />
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate text-left">{m.label}</span>
                    <CaretRight size={14} className={`transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                  </>
                )}
              </button>
              {isOpen && (
                <div className="ml-5 mt-0.5 space-y-0.5 border-l border-white/20 pl-3">
                  {m.children.map((c) => (
                    <NavLink
                      key={c.id}
                      to={`/erp/${c.id}`}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        `block truncate rounded-md px-2 py-1.5 text-[13px] ${
                          isActive ? 'bg-brand-light font-bold' : 'text-white/75 hover:bg-white/10 hover:text-white'
                        }`
                      }
                    >
                      {c.label}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom item */}
      <div className="border-t border-white/15 p-3">
        <NavLink to="/" onClick={signOut} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-white/85 hover:bg-white/10" title="Logout">
          <SignOut size={20} />
          {!collapsed && <span>Logout</span>}
        </NavLink>
      </div>
    </aside>
  );
}
