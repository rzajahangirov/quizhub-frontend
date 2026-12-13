import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './components/Icons';
import type { IconName } from './components/Icons';
import { describeError } from './lib/api';
import { accountHome, useAuth } from './lib/auth';
import type { Role } from './lib/auth';
import { Discover, DiscoverDetail } from './v2/Discover';
import { Achievements, Bookmarks, LearnerDashboard, LearnerHistory, LearnerProgress, LearnerResult, LearnerSettings } from './v2/Learner';
import { Leaderboard } from './v2/Leaderboard';
import { BankDetail, QuestionBanks } from './v2/QuestionBank';
import { AssignmentDetail, ClassroomDetail, Classrooms } from './v2/Classrooms';
import { Grading } from './v2/Grading';
import { LiveEntry, LiveHost, LiveSessions } from './v2/Live';
import { Admin, Inbox } from './v2/Operations';
import { Feedback, Loading } from './components/Feedback';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { PlayPreview } from './pages/PlayPreview';
import { PlayerPage } from './pages/PlayerPage';
import { GuestResult } from './pages/GuestResult';
import { TeacherDashboard } from './pages/TeacherDashboard';
import { TeacherEditor } from './pages/TeacherEditor';
import { TeacherPreview } from './pages/TeacherPreview';
import { TeacherResults } from './pages/TeacherResults';

type NavItem = { to: string; label: string; short?: string; icon: IconName; end?: boolean };

// One navigation per role: the header shows it on wide screens, a bottom tab bar on phones.
const navigation: Record<Role | 'GUEST', NavItem[]> = {
  GUEST: [
    { to: '/', label: 'Ana səhifə', icon: 'home', end: true },
    { to: '/discover', label: 'Kəşf et', icon: 'compass' },
    { to: '/leaderboard', label: 'Sıralama', icon: 'trophy' },
  ],
  STUDENT: [
    { to: '/student', label: 'Panel', icon: 'home', end: true },
    { to: '/discover', label: 'Kəşf et', icon: 'compass' },
    { to: '/leaderboard', label: 'Sıralama', icon: 'trophy' },
    { to: '/student/classrooms', label: 'Siniflər', icon: 'users' },
    { to: '/student/settings', label: 'Profil', icon: 'user' },
  ],
  TEACHER: [
    { to: '/teacher', label: 'Viktorinalar', icon: 'grid', end: true },
    { to: '/teacher/question-bank', label: 'Sual bankı', icon: 'layers' },
    { to: '/teacher/classrooms', label: 'Siniflər', icon: 'users' },
    { to: '/teacher/live', label: 'Canlı oyun', icon: 'bolt' },
    { to: '/teacher/grading', label: 'Qiymətləndirmə', short: 'Qiymət', icon: 'check' },
  ],
  SUPER_ADMIN: [{ to: '/admin', label: 'İdarəetmə', icon: 'grid' }],
};
const roleNames: Record<Role, string> = { STUDENT: 'Tələbə', TEACHER: 'Müəllim', SUPER_ADMIN: 'Admin' };

function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><span /><span /><span /><span /></span>;
}

function Shell() {
  const { account, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const items = navigation[account?.role ?? 'GUEST'];
  // The player and live screens stay distraction-free on phones.
  const playing = /^\/(attempt|play|result|live)\//.test(pathname);
  const [dark, setDark] = useState(() => localStorage.getItem('quizhub.theme') === 'dark');
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('quizhub.theme', dark ? 'dark' : 'light');
  }, [dark]);

  async function signOut() {
    setError('');
    setLeaving(true);
    try {
      await logout();
      navigate('/');
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setLeaving(false);
    }
  }

  return <div className={playing ? 'app' : 'app has-bottom-nav'}>
    <a className="skip-link" href="#main-content">Məzmuna keç</a>
    <header className="site-header">
      <div className="header-inner">
        <Link to={account ? accountHome(account.role) : '/'} className="wordmark" aria-label="QuizHub ana səhifə"><BrandMark />QuizHub</Link>
        <nav className="app-nav" aria-label="Əsas naviqasiya">
          {items.map(item => <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">{item.label}</NavLink>)}
        </nav>
        <div className="header-tools">
          {account && <span className="role-chip">{roleNames[account.role]}</span>}
          {account && <NavLink to="/notifications" className="nav-link" aria-label="Bildirişlər"><Icon name="bell" /></NavLink>}
          {account ? <button className="text-button" disabled={leaving} onClick={() => void signOut()}>Çıxış</button>
            : <Link to="/login" className="text-button nav-link">Daxil ol</Link>}
          <button className="theme-toggle" aria-label="Tünd tema" aria-pressed={dark}
            onClick={() => setDark(value => !value)}><span aria-hidden="true">{dark ? '☀' : '☾'}</span></button>
        </div>
      </div>
    </header>
    <div id="main-content" tabIndex={-1}>
      {error && <div className="content"><Feedback>{error}</Feedback></div>}
      {import.meta.env.DEV && import.meta.env.VITE_PRODUCT_V2_MOCK === 'true' && <p className="demo-notice">Sınaq rejimi · Nümunə məlumatlar</p>}
      <Outlet />
    </div>
    {!playing && <nav className="bottom-nav" aria-label="Mobil naviqasiya">
      {items.map(item => <NavLink key={item.to} to={item.to} end={item.end}><Icon name={item.icon} />{item.short ?? item.label}</NavLink>)}
    </nav>}
  </div>;
}

function RoleGuard({ role }: { role?: Role }) {
  const auth = useAuth();
  if (!auth.ready) return <main className="content"><Loading /></main>;
  if (!auth.account) return <Navigate to="/login" replace />;
  if (role && auth.account.role !== role) return <main className="content"><Feedback>Bu bölmə üçün icazəniz yoxdur.</Feedback></main>;
  return <Outlet />;
}

function MissingPage() {
  return <main className="content narrow"><div className="panel form-stack">
    <h1>Səhifə tapılmadı</h1><Link to="/" className="button primary">Ana səhifəyə qayıt</Link>
  </div></main>;
}

export function App() {
  return <Routes>
    <Route element={<Shell />}>
      <Route index element={<HomePage />} />
      <Route path="login" element={<AuthPage key="login" />} />
      <Route path="register" element={<AuthPage key="register" register />} />
      <Route path="student/register" element={<AuthPage key="student-register" register student />} />
      <Route path="discover" element={<Discover />} />
      <Route path="discover/:id" element={<DiscoverDetail />} />
      <Route path="leaderboard" element={<Leaderboard />} />
      <Route path="live/:pin" element={<LiveEntry />} />
      <Route element={<RoleGuard />}><Route path="notifications" element={<Inbox />} /></Route>
      <Route element={<RoleGuard role="SUPER_ADMIN" />}><Route path="admin" element={<Admin />} /></Route>
      <Route element={<RoleGuard role="STUDENT" />}>
        <Route path="student" element={<LearnerDashboard />} />
        <Route path="student/history" element={<LearnerHistory />} />
        <Route path="student/history/:id" element={<LearnerResult />} />
        <Route path="student/progress" element={<LearnerProgress />} />
        <Route path="student/achievements" element={<Achievements />} />
        <Route path="student/bookmarks" element={<Bookmarks />} />
        <Route path="student/settings" element={<LearnerSettings />} />
        <Route path="student/classrooms" element={<Classrooms />} />
        <Route path="student/classrooms/:id" element={<ClassroomDetail />} />
        <Route path="student/assignments/:id" element={<AssignmentDetail />} />
      </Route>
      <Route path="play/:code" element={<PlayPreview />} />
      <Route path="attempt/:id" element={<PlayerPage />} />
      <Route path="result/:id" element={<GuestResult />} />
      <Route element={<RoleGuard role="TEACHER" />}>
        <Route path="teacher" element={<TeacherDashboard />} />
        <Route path="teacher/question-bank" element={<QuestionBanks />} />
        <Route path="teacher/question-bank/:id" element={<BankDetail />} />
        <Route path="teacher/classrooms" element={<Classrooms teacher />} />
        <Route path="teacher/classrooms/:id" element={<ClassroomDetail teacher />} />
        <Route path="teacher/assignments/:id" element={<AssignmentDetail teacher />} />
        <Route path="teacher/grading" element={<Grading />} />
        <Route path="teacher/live" element={<LiveSessions />} />
        <Route path="teacher/live/:id" element={<LiveHost />} />
        <Route path="teacher/quizzes/:id/edit" element={<TeacherEditor />} />
        <Route path="teacher/quizzes/:id/preview" element={<TeacherPreview />} />
        <Route path="teacher/quizzes/:id/results" element={<TeacherResults />} />
      </Route>
      <Route path="*" element={<MissingPage />} />
    </Route>
  </Routes>;
}
