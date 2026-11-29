import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SpinnerGap } from '@phosphor-icons/react';
import ErpLayout from './layouts/ErpLayout';
import Dashboard from './pages/erp/Dashboard';
import ModulePlaceholder from './pages/erp/ModulePlaceholder';
import StudentProfile from './pages/erp/students/StudentProfile';
import StudentForm from './pages/erp/students/StudentForm';
import StaffProfile from './pages/erp/hr/StaffProfile';
import StaffForm from './pages/erp/hr/StaffForm';
import Account from './pages/erp/Account';
import ClassDetail from './pages/erp/classes/ClassDetail';
import ClassForm from './pages/erp/classes/ClassForm';
import ExamDetail from './pages/erp/exams/ExamDetail';
import MarksEntry from './pages/erp/exams/MarksEntry';
import Results from './pages/erp/exams/Results';
import CertificatePrint from './pages/erp/certificates/CertificatePrint';
import ErpMessages from './pages/erp/messages/Messages';
import { NewsPost, AlbumPage } from './pages/site/LiveContent';
import SiteLayout from './layouts/SiteLayout';
import Home from './pages/site/Home';
import { About, Academics, Gallery, News, Admissions, Faq, Contact } from './pages/site/Pages';
import { fetchMe } from './lib/api';
import SignIn from './pages/auth/SignIn';
import Setup from './pages/auth/Setup';
import StudentAppLayout from './layouts/StudentAppLayout';
import AppHome from './pages/app/Home';
import AppTools from './pages/app/Tools';
import { Alerts, Settings, ToolScreen } from './pages/app/OtherScreens';

/**
 * Verifies the session cookie with the server. area="erp" is for staff (students/parents are sent to the app);
 * area="app" is for students/parents (staff are sent to the ERP).
 */
function RequireAuth({ children, area = 'erp' }) {
  const [state, setState] = useState('checking');
  useEffect(() => {
    let live = true;
    fetchMe().then((me) => {
      if (!live) return;
      if (!me) return setState('no');
      const portal = ['student', 'parent'].includes(me.user.role);
      setState(area === 'app' ? (portal ? 'ok' : 'erp') : (portal ? 'app' : 'ok'));
    });
    return () => { live = false; };
  }, [area]);
  if (state === 'checking') {
    return <div className="grid h-full place-items-center text-brand"><SpinnerGap size={32} className="animate-spin" /></div>;
  }
  if (state === 'app') return <Navigate to="/app" replace />;
  if (state === 'erp') return <Navigate to="/erp" replace />;
  return state === 'ok' ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Single-school installation: one sign-in page; first-run setup creates the school. */}
        <Route path="/" element={<SignIn />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/signin" element={<Navigate to="/" replace />} />

        <Route path="/erp" element={<RequireAuth><ErpLayout /></RequireAuth>}>
          <Route index element={<Dashboard />} />
          <Route path="account" element={<Account />} />
          <Route path=":moduleId" element={<ModulePlaceholder />} />
          <Route path="certificates/print" element={<CertificatePrint />} />
          <Route path="messages" element={<ErpMessages />} />
          <Route path="students/:id" element={<StudentProfile />} />
          <Route path="students/:id/edit" element={<StudentForm />} />
          <Route path="staff/:id" element={<StaffProfile />} />
          <Route path="staff/:id/edit" element={<StaffForm />} />
          <Route path="classes/:id" element={<ClassDetail />} />
          <Route path="classes/:id/edit" element={<ClassForm />} />
          <Route path="exams/:id" element={<ExamDetail />} />
          <Route path="exams/:id/papers/:paperId" element={<MarksEntry />} />
          <Route path="exams/:id/results" element={<Results />} />
        </Route>

        <Route path="/site" element={<SiteLayout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="academics" element={<Academics />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="gallery/:id" element={<AlbumPage />} />
          <Route path="news" element={<News />} />
          <Route path="news/:id" element={<NewsPost />} />
          <Route path="admissions" element={<Admissions />} />
          <Route path="faq" element={<Faq />} />
          <Route path="contact" element={<Contact />} />
        </Route>
        {/* Student app (PWA screens). Student login is not built yet; uses a demo student. */}
        <Route path="/app" element={<RequireAuth area="app"><StudentAppLayout /></RequireAuth>}>
          <Route index element={<AppHome />} />
          <Route path="tools" element={<AppTools />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="settings" element={<Settings />} />
          <Route path="tool/:toolId" element={<ToolScreen />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
