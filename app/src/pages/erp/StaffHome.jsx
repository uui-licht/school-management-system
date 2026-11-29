import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LockSimple, Megaphone, PushPin } from '@phosphor-icons/react';
import { menuFor } from '../../data/menu';
import { getSession, commApi } from '../../lib/api';
import { useCurrentSchool } from '../../config/brand';
import MyCheckIn from './MyCheckIn';

const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Home page for teacher/staff logins: shortcuts to the sections they are allowed to open. */
export default function StaffHome() {
  const me = useCurrentSchool();
  const groups = menuFor(getSession()).filter((m) => m.children);
  const [notices, setNotices] = useState([]);
  useEffect(() => { commApi.myNotices().then((r) => r.ok && setNotices(r.data)); }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Welcome, {me.userName}</h1>
        <p className="text-sm muted">{me.schoolName} · {today}</p>
      </div>
      <MyCheckIn />
      {notices.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 flex items-center gap-2 font-black"><Megaphone size={20} className="text-brand" /> Staff notices</h2>
          <ul className="divide-y divide-line dark:divide-slate-800">
            {notices.map((n) => (
              <li key={n.id} className="py-2">
                <p className="font-semibold">{n.pinned && <PushPin size={14} weight="fill" className="mr-1 inline text-brand" />}{n.title}</p>
                <p className="whitespace-pre-line text-sm muted">{n.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {groups.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <LockSimple size={36} className="text-brand" />
          <p className="font-bold">No sections have been opened for you yet.</p>
          <p className="text-sm muted">Ask the principal to give you access.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <section key={g.id} className="card p-4">
              <h2 className="mb-2 flex items-center gap-2 font-black"><g.icon size={20} className="text-brand" /> {g.label}</h2>
              <ul className="space-y-1">
                {g.children.map((c) => (
                  <li key={c.id}><Link to={`/erp/${c.id}`} className="block rounded-md px-2 py-1.5 text-sm hover:bg-slate-100 hover:text-brand dark:hover:bg-slate-800">{c.label}</Link></li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
