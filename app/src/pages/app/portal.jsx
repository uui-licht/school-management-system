import { createContext, useContext, useEffect, useState } from 'react';
import { SpinnerGap } from '@phosphor-icons/react';
import { portalApi } from '../../lib/api';

// Signed-in student, or a parent and their children; `child` is the student being viewed.
const Ctx = createContext(null);
export const usePortal = () => useContext(Ctx);

const KEY = 'portal-child';

export function PortalProvider({ children }) {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const [childId, setChildId] = useState(() => { try { return Number(localStorage.getItem(KEY)) || null; } catch { return null; } });

  const [unread, setUnread] = useState(0);
  const refreshNotices = () => portalApi.notices().then((r) => r.ok && setUnread(r.data.unread));
  const [msgUnread, setMsgUnread] = useState(0);
  const refreshMessages = () => portalApi.msgUnread().then((r) => r.ok && setMsgUnread(r.data.unread));

  useEffect(() => {
    portalApi.me().then((r) => (r.ok ? setMe(r.data) : setError(r.data.error || 'Could not load your account.')));
    refreshNotices();
    refreshMessages();
    const t = setInterval(refreshMessages, 60000);
    return () => clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="p-10 text-center text-sm font-semibold text-kpi-red">{error}</p>;
  if (!me) return <div className="grid h-64 place-items-center text-brand"><SpinnerGap size={28} className="animate-spin" /></div>;

  const child = me.children.find((k) => k.id === childId) || me.children[0] || null;
  const choose = (id) => { setChildId(id); try { localStorage.setItem(KEY, String(id)); } catch { /* ignore */ } };
  return <Ctx.Provider value={{ ...me, child, choose, unread, refreshNotices, msgUnread, refreshMessages }}>{children}</Ctx.Provider>;
}

export function Avatar({ kid, size = 48 }) {
  const url = portalApi.photoUrl(kid);
  return url ? (
    <img src={url} alt="" className="shrink-0 rounded-full border-2 border-white object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full border-2 border-white bg-brand-gold font-black text-brand-navy" style={{ width: size, height: size }}>
      {(kid?.name || '?')[0]}
    </span>
  );
}

export const classOf = (k) => (k ? (k.section ? `${k.className} – ${k.section}` : k.className) : '');
