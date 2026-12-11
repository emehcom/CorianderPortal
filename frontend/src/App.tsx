import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, ClipboardCheck, ClipboardList, CreditCard, GraduationCap, LayoutDashboard, LogOut, Megaphone, Menu, PanelLeftClose, PanelLeftOpen, ShieldCheck, Users } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { api, type ApiResponse } from './services/api';
import type { AdmissionSession, User } from './types';
import { getErrorMessage } from './utils/getErrorMessage';
import Brand from './components/common/Brand';
import ThemeToggle from './components/common/ThemeToggle';
import ProfileAvatar from './components/common/ProfileAvatar';
import ApplicationStatusBanner from './components/common/ApplicationStatusBanner';
import ApplyPage from './pages/public/ApplyPage';
import ApplicantDashboard from './pages/applicant/ApplicantDashboard';
import AdmissionOverview from './pages/admin/AdmissionOverview';
import ExamManagement from './pages/admin/ExamManagement';
import AcademicManagement from './pages/admin/AcademicManagement';
import FeeManagement from './pages/admin/FeeManagement';
import StaffManagement from './pages/admin/StaffManagement';
import AnnouncementManagement from './pages/admin/AnnouncementManagement';
import AttendanceReports from './pages/admin/AttendanceReports';
import StaffDashboard from './pages/staff/StaffDashboard';
import StudentDashboard from './pages/student/StudentDashboard';
import ParentDashboard from './pages/parent/ParentDashboard';

function AppFrame() {
  const { user, loading, error, refresh } = useAuth();
  if (loading) return <div className="loading-screen">Loading Coriander Portal…</div>;
  return (
    <>
      {error && <div className="global-error" role="alert">{error}<button onClick={() => void refresh()}>Retry</button></div>}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/apply" element={<ApplyPage />} />
        <Route path="/login" element={user ? <Navigate to="/portal" replace /> : <LoginPage />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/portal" element={!user ? <Navigate to="/login" replace /> : user.role === 'applicant' ? <ApplicantDashboard /> : user.role === 'student' ? <StudentDashboard /> : user.role === 'parent' ? <ParentDashboard /> : user.role === 'teacher' || user.role === 'principal' ? <StaffDashboard /> : user.role === 'admin' ? <DashboardPage /> : <Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return <ThemeProvider><AuthProvider><AppFrame /></AuthProvider></ThemeProvider>;
}

function Header({ signedIn = false }: { signedIn?: boolean }) {
  return <header className="topbar">
    <Brand />
    <nav><a href="/#about">About</a><a href="/#learning">Learning</a><ThemeToggle /><Link className="nav-cta" to={signedIn ? '/portal' : '/login'}>{signedIn ? 'Portal' : 'Sign in'}<ArrowRight size={16} /></Link></nav>
  </header>;
}

function HomePage() {
  return <div className="public-page">
    <Header />
    <ApplicationStatusBanner />
    <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span /> Learning with purpose</div>
          <h1>Rooted in learning.<br /><em>Growing leaders.</em></h1>
          <p>A welcoming school community where every learner can grow in confidence, knowledge and purpose. Explore Coriander or apply to join us.</p>
          <div className="hero-actions"><Link className="button button-primary" to="/apply">Apply for admission <ArrowRight size={17} /></Link><a className="text-link" href="#learning">Discover Coriander <span>↘</span></a></div>
          <div className="hero-note"><ShieldCheck size={17} /> A safe, supportive place to learn and grow</div>
        </div>
        <div className="hero-art" aria-label="Coriander School students">
          <img className="hero-photo" src="/images/school-02.jpg" alt="Coriander students smiling together in school uniform" />
          <div className="hero-photo-shade" />
          <div className="hero-photo-caption"><span>WELCOME TO</span><b>Coriander School</b><small>Secondary School</small></div>
          <div className="hero-photo-seal"><img src="/images/coriander-logo.png" alt="" /></div>
        </div>
      </section>
      <section id="about" className="intro-section">
        <div className="section-label">Welcome to Coriander</div>
        <h2>Room to grow, support to thrive.</h2>
        <p>We support secondary school learners with the knowledge, confidence and guidance to prepare for their next chapter. More about our story and facilities will be added when official school information is available.</p>
      </section>
      <section id="learning" className="division-grid secondary-school-focus">
        <article className="division-card secondary-card"><div className="card-icon"><GraduationCap /></div><div className="section-label">Coriander Secondary School</div><h3>Ready for what’s next.</h3><p>A focused learning environment where students build strong foundations, develop independence and prepare for future opportunities.</p><Link to="/apply">Explore admissions <ArrowRight size={16} /></Link></article>
      </section>
      <section className="school-gallery">
        <div className="gallery-heading"><div><div className="section-label">Our school community</div><h2>Every day is a chance to grow.</h2></div><p>Meet the learners and educators who make Coriander School a place to belong.</p></div>
        <div className="gallery-grid">
          <figure className="gallery-feature"><img src="/images/school-01.jpg" alt="Young learners and their teacher together at school" /><figcaption>Learning together</figcaption></figure>
          <figure><img src="/images/school-03.jpg" alt="Coriander students standing together" /><figcaption>Growing in confidence</figcaption></figure>
          <figure><img src="/images/school-04.jpg" alt="Students in school uniform" /><figcaption>Ready for what’s next</figcaption></figure>
          <figure><img src="/images/school-05.jpg" alt="Students sharing a creative moment" /><figcaption>Room to explore</figcaption></figure>
        </div>
      </section>
      <section className="portal-banner"><div><div className="section-label">The school community</div><h2>Everything in one place.</h2><p>Students, parents, and staff can securely access the tools they need.</p></div><Link className="button button-light" to="/login">Open school portal <ArrowRight size={17} /></Link></section>
    </main>
    <footer><span>© {new Date().getFullYear()} Coriander School</span><span>Official school details will be added when provided.</span></footer>
  </div>;
}

function LoginPage() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      await api.post<ApiResponse<{ user: User }>>('/auth/login', { schoolSlug: 'coriander-school', ...form });
      await refresh(); navigate('/portal');
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };
  return <AuthShell title="Welcome back." subtitle="Sign in to your Coriander School account.">
    <form className="form" onSubmit={submit}>
      <Field label="Email or registration number"><input autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <Field label="Password"><input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
      {error && <div className="notice error">{error}</div>}
      <button className="button button-primary full-width" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={17} /></button>
    </form>
  </AuthShell>;
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <div className="auth-page"><Header /><div className="auth-wrap"><div className="auth-aside"><div className="section-label">Your school, connected</div><h1>Learning is a<br /><em>shared journey.</em></h1><p>One secure place for students, parents, and school teams to stay connected.</p><div className="auth-illustration"><Users size={42} /><span>Students · Parents · Teachers</span></div></div><section className="auth-panel"><div className="section-label">Coriander School Portal</div><h2>{title}</h2><p>{subtitle}</p>{children}</section></div></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function DashboardPage() {
  const { user, signOut } = useAuth();
  const [error, setError] = useState('');
  const [sessions, setSessions] = useState<AdmissionSession[]>([]);
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(true);

  const load = async () => {
    setBusy(true); setError('');
    try {
      if (user?.role === 'admin') {
        const [dashboardResponse, sessionsResponse] = await Promise.all([
          api.get<ApiResponse<{ metrics: Record<string, number> }>>('/dashboard'),
          api.get<ApiResponse<{ sessions: AdmissionSession[] }>>('/admission-sessions'),
        ]);
        setMetrics(dashboardResponse.data.data.metrics);
        setSessions(sessionsResponse.data.data.sessions);
      }
      return true;
    } catch (e) { setError(getErrorMessage(e)); }
    finally { setBusy(false); }
    return false;
  };

  useEffect(() => { void load(); }, []);

  if (user?.role === 'admin') {
    return <AdminWorkspace
      user={user}
      metrics={metrics}
      sessions={sessions}
      busy={busy}
      error={error}
      onReload={load}
    />;
  }

  return <div className="dashboard-page">
    <header className="portal-header"><Brand detail="SCHOOL PORTAL" /><div className="user-area"><ProfileAvatar fullName={user?.fullName ?? ''} profilePicture={user?.profilePicture} className="user-avatar" /><div><b>{user?.fullName}</b><small>{user?.role}</small></div><button className="icon-button" aria-label="Sign out" onClick={async () => { await signOut(); window.location.assign('/'); }}><LogOut size={18} /></button></div></header>
    <main className="dashboard-main">
      <div className="dashboard-heading"><div><div className="section-label">Teacher account</div><h1>Your school workspace.</h1><p>Your school account is active.</p></div></div>
      {error && <div className="notice error">{error}</div>}
      <TeacherWorkspaceNotice />
    </main>
  </div>;
}

function TeacherWorkspaceNotice() {
  return <section className="data-panel">
    <div className="panel-heading"><div><div className="section-label">Teacher account</div><h2>Teacher workspace</h2></div></div>
    <p className="empty-state">Teacher class assignments and academic tools are not part of this initial release. Contact your school administrator for access details.</p>
  </section>;
}

function AdminWorkspace({ user, metrics, sessions, busy, error, onReload }: { user: User; metrics: Record<string, number>; sessions: AdmissionSession[]; busy: boolean; error: string; onReload: () => Promise<boolean> }) {
  const { signOut } = useAuth();
  const [activeView, setActiveView] = useState<'overview' | 'exam' | 'admissions' | 'course' | 'fees' | 'staff' | 'attendance' | 'announcements'>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [createdSessionId, setCreatedSessionId] = useState('');
  const cards = [['Active students', metrics.totalStudents ?? 0], ['Pending applications', metrics.pendingAdmissions ?? 0], ['Qualified applicants', metrics.qualifiedApplicants ?? 0], ['Staff', metrics.staffCount ?? 0]];
  const viewCopy = {
    overview: ['Admin overview', 'A live snapshot of activity across your school.'],
    exam: ['Exam', 'Set application times, publish the exam schedule and location, and enter scores after the exam.'],
    admissions: ['Admission overview', 'Review applicants, exam progress, and recorded scores.'],
    course: ['Course', 'Manage course registration and results.'],
    fees: ['Fees', 'Manage school fee schedules.'],
    staff: ['Staff accounts', 'Create staff accounts and assign positions and courses.'],
    attendance: ['Attendance', 'Review attendance, follow up on repeated absences, and export reports.'],
    announcements: ['Announcement', 'Release and manage announcements for selected school accounts.'],
  } as const;
  const [title, description] = viewCopy[activeView];

  return <div className={`admin-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="admin-sidebar" id="admin-sidebar">
      <div className="admin-sidebar-brand">
        <Brand detail="ADMIN PORTAL" />
        <button
          className="admin-sidebar-toggle"
          type="button"
          aria-label={sidebarCollapsed ? 'Expand admin sidebar' : 'Collapse admin sidebar'}
          aria-expanded={!sidebarCollapsed}
          aria-controls="admin-sidebar"
          title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        >
          <span className="sidebar-toggle-desktop">{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</span>
          <span className="sidebar-toggle-mobile">{sidebarCollapsed ? <Menu size={19} /> : <PanelLeftClose size={18} />}</span>
        </button>
      </div>
      <div className="admin-menu-label">Workspace</div>
      <nav className="admin-menu" id="admin-menu" aria-label="Admin menu">
        <button title="Admin overview" className={activeView === 'overview' ? 'active' : ''} aria-current={activeView === 'overview' ? 'page' : undefined} onClick={() => setActiveView('overview')}><LayoutDashboard size={18} /><span>Admin overview</span></button>
        <button title="Exam" className={activeView === 'exam' ? 'active' : ''} aria-current={activeView === 'exam' ? 'page' : undefined} onClick={() => setActiveView('exam')}><CalendarDays size={18} /><span>Exam</span></button>
        <button title="Admission overview" className={activeView === 'admissions' ? 'active' : ''} aria-current={activeView === 'admissions' ? 'page' : undefined} onClick={() => setActiveView('admissions')}><ClipboardList size={18} /><span>Admission overview</span></button>
        <button title="Course" className={activeView === 'course' ? 'active' : ''} aria-current={activeView === 'course' ? 'page' : undefined} onClick={() => setActiveView('course')}><BookOpen size={18} /><span>Course</span></button>
        <button title="Fees" className={activeView === 'fees' ? 'active' : ''} aria-current={activeView === 'fees' ? 'page' : undefined} onClick={() => setActiveView('fees')}><CreditCard size={18} /><span>Fees</span></button>
        <button title="Staff accounts" className={activeView === 'staff' ? 'active' : ''} aria-current={activeView === 'staff' ? 'page' : undefined} onClick={() => setActiveView('staff')}><Users size={18} /><span>Staff accounts</span></button>
        <button title="Attendance" className={activeView === 'attendance' ? 'active' : ''} aria-current={activeView === 'attendance' ? 'page' : undefined} onClick={() => setActiveView('attendance')}><ClipboardCheck size={18} /><span>Attendance</span></button>
        <button title="Announcement" className={activeView === 'announcements' ? 'active' : ''} aria-current={activeView === 'announcements' ? 'page' : undefined} onClick={() => setActiveView('announcements')}><Megaphone size={18} /><span>Announcement</span></button>
      </nav>
      <div className="admin-sidebar-footer">
        <div className="admin-sidebar-user"><ProfileAvatar fullName={user.fullName} profilePicture={user.profilePicture} className="user-avatar" /><div><b>{user.fullName}</b><small>Administrator</small></div></div>
        <ThemeToggle />
        <button className="admin-logout" title="Logout" aria-label="Logout" onClick={async () => { await signOut(); window.location.assign('/'); }}><LogOut size={17} /><span>Logout</span></button>
      </div>
    </aside>
    <div className="admin-workspace">
      <header className="admin-topbar"><div><span className="section-label">Coriander School · Administration</span><b>{title}</b></div><ProfileAvatar fullName={user.fullName} profilePicture={user.profilePicture} className="admin-topbar-avatar" /></header>
      <main className="admin-content">
        <div className="dashboard-heading"><div><div className="section-label">Welcome, {user.fullName.split(' ')[0]}</div><h1>{title}</h1><p>{description}</p></div></div>
        {error && <div className="notice error" role="alert">{error}</div>}
        {activeView === 'overview'
          ? <AdminOverview cards={cards} sessions={sessions} busy={busy} onViewAdmissions={() => setActiveView('admissions')} />
          : activeView === 'exam'
            ? <ExamManagement sessions={sessions} onReload={onReload} initialSelectedId={createdSessionId} />
            : activeView === 'admissions'
              ? <AdmissionOverview sessions={sessions} onReload={onReload} onSessionCreated={(sessionId) => { setCreatedSessionId(sessionId); setActiveView('exam'); }} />
              : activeView === 'course'
                ? <AcademicManagement />
                : activeView === 'fees'
                  ? <FeeManagement />
                  : activeView === 'staff'
                    ? <StaffManagement />
                    : activeView === 'attendance'
                      ? <AttendanceReports />
                      : <AnnouncementManagement />}
      </main>
    </div>
  </div>;
}

function AdminOverview({ cards, sessions, busy, onViewAdmissions }: { cards: (string | number)[][]; sessions: AdmissionSession[]; busy: boolean; onViewAdmissions: () => void }) {
  return <>
    <div className="metric-grid">{cards.map(([label, count], i) => <article className="metric-card" key={label as string}><span className={`metric-icon tone-${i}`}><Users size={19} /></span><span>{label}</span><strong>{busy ? '—' : count}</strong><small>Live school records</small></article>)}</div>
    <section className="data-panel admin-overview-panel">
      <div className="panel-heading"><div><div className="section-label">Admission activity</div><h2>Admission sessions</h2></div><button className="small-action" onClick={onViewAdmissions}>Admission overview <ArrowRight size={14} /></button></div>
      {busy ? <p className="empty-state">Loading admission sessions…</p>
        : !sessions.length ? <p className="empty-state">No admission sessions yet. Use the Exam menu to create a session and set its schedule.</p>
          : <div className="admin-session-list">{sessions.slice(0, 4).map((session) => <article key={session._id} className="admin-session-row"><div><b>{session.year} admission</b><span>{session.applicantCount ?? 0} applicants · Cut-off {session.cutOffMark}/{session.maxScore}</span></div><span className={`status status-${session.status}`}>{session.status.replace('_', ' ')}</span></article>)}</div>}
    </section>
  </>;
}

