import { useEffect, useState } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { describeError } from './lib/api';
import { useAuth } from './lib/auth';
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

function Shell() {
  const { teacher, logout } = useAuth();
  const navigate = useNavigate();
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

  return <>
    <a className="skip-link" href="#main-content">Məzmuna keç</a>
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="wordmark" aria-label="QuizHub ana səhifə"><span className="brand-mark" aria-hidden="true">Q</span>QuizHub</Link>
        <nav aria-label="Əsas naviqasiya">
          <Link to="/teacher">Müəllim paneli</Link>
          {teacher && <button className="text-button" disabled={leaving} onClick={() => void signOut()}>Çıxış</button>}
          <button className="theme-toggle" aria-label="Tünd tema" aria-pressed={dark}
            onClick={() => setDark(value => !value)}><span aria-hidden="true">{dark ? '☀' : '☾'}</span></button>
        </nav>
      </div>
    </header>
    <div id="main-content" tabIndex={-1}>
      {error && <div className="content"><Feedback>{error}</Feedback></div>}
      <Outlet />
    </div>
  </>;
}

function TeacherGuard() {
  const auth = useAuth();
  if (!auth.ready) return <main className="content"><Loading /></main>;
  return auth.teacher ? <Outlet /> : <Navigate to="/login" replace />;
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
      <Route path="play/:code" element={<PlayPreview />} />
      <Route path="attempt/:id" element={<PlayerPage />} />
      <Route path="result/:id" element={<GuestResult />} />
      <Route element={<TeacherGuard />}>
        <Route path="teacher" element={<TeacherDashboard />} />
        <Route path="teacher/quizzes/:id/edit" element={<TeacherEditor />} />
        <Route path="teacher/quizzes/:id/preview" element={<TeacherPreview />} />
        <Route path="teacher/quizzes/:id/results" element={<TeacherResults />} />
      </Route>
      <Route path="*" element={<MissingPage />} />
    </Route>
  </Routes>;
}
