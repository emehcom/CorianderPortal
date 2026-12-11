import { useEffect, useState } from 'react';
import { BookOpen, GraduationCap, LayoutDashboard, LogOut, Megaphone, Menu, PanelLeftClose, PanelLeftOpen, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { StudentDashboardData } from '../../types';
import Brand from '../../components/common/Brand';
import ThemeToggle from '../../components/common/ThemeToggle';
import ParentManagement from './ParentManagement';
import AnnouncementInbox from '../../components/common/AnnouncementInbox';
import ProfileAvatar from '../../components/common/ProfileAvatar';

function termName(term: string) {
  return term.replace('term', 'Term ');
}

export default function StudentDashboard() {
  const { user, signOut } = useAuth();
  const [activeView, setActiveView] = useState<'overview' | 'parents' | 'registration' | 'results' | 'announcements'>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);
  const [busy, setBusy] = useState(true);
  const [registeringCourseId, setRegisteringCourseId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setError('');
    try {
      const { data } = await api.get<ApiResponse<StudentDashboardData>>('/student/dashboard');
      setDashboard(data.data);
      return true;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      return false;
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const registerForCourse = async (courseId: string) => {
    setError('');
    setNotice('');
    setRegisteringCourseId(courseId);
    try {
      await api.post('/student/courses', { courseId });
      if (await load()) setNotice('Course registered successfully.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setRegisteringCourseId('');
    }
  };

  const student = dashboard?.student;
  const fullName = student
    ? [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ')
    : user?.fullName ?? '';
  const viewCopy = {
    overview: ['Student overview', 'Your student information and admission record.'],
    parents: ['Parent', 'Manage parent accounts and access to your student information.'],
    registration: ['Course registration', 'Browse courses available to your class and register.'],
    results: ['Course results', 'Review your course scores and academic progress.'],
    announcements: ['Announcement', 'View school announcements and manage push notifications.'],
  } as const;
  const [title, description] = viewCopy[activeView];

  return <div className={`dashboard-page student-dashboard student-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="student-sidebar" id="student-sidebar">
      <div className="student-sidebar-brand">
        <Brand detail="STUDENT PORTAL" />
        <button
          className="student-sidebar-toggle"
          type="button"
          aria-label={sidebarCollapsed ? 'Expand student sidebar' : 'Collapse student sidebar'}
          aria-expanded={!sidebarCollapsed}
          aria-controls="student-sidebar"
          title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        >
          <span className="student-toggle-desktop">{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</span>
          <span className="student-toggle-mobile">{sidebarCollapsed ? <Menu size={19} /> : <PanelLeftClose size={18} />}</span>
        </button>
      </div>
      <div className="student-menu-label">Student portal</div>
      <nav className="student-menu" aria-label="Student menu">
        <button title="Student overview" className={activeView === 'overview' ? 'active' : ''} aria-current={activeView === 'overview' ? 'page' : undefined} onClick={() => setActiveView('overview')}><LayoutDashboard size={18} /><span>Student overview</span></button>
        <button title="Parent" className={activeView === 'parents' ? 'active' : ''} aria-current={activeView === 'parents' ? 'page' : undefined} onClick={() => setActiveView('parents')}><Users size={18} /><span>Parent</span></button>
        <button title="Course registration" className={activeView === 'registration' ? 'active' : ''} aria-current={activeView === 'registration' ? 'page' : undefined} onClick={() => setActiveView('registration')}><BookOpen size={18} /><span>Course registration</span></button>
        <button title="Course results" className={activeView === 'results' ? 'active' : ''} aria-current={activeView === 'results' ? 'page' : undefined} onClick={() => setActiveView('results')}><GraduationCap size={18} /><span>Course results</span></button>
        <button title="Announcement" className={activeView === 'announcements' ? 'active' : ''} aria-current={activeView === 'announcements' ? 'page' : undefined} onClick={() => setActiveView('announcements')}><Megaphone size={18} /><span>Announcement</span></button>
      </nav>
      <div className="student-sidebar-footer">
        <div className="student-sidebar-user"><ProfileAvatar fullName={fullName} profilePicture={user?.profilePicture} className="user-avatar" /><div><b>{fullName}</b><small>Student · {user?.registrationNumber}</small></div></div>
        <ThemeToggle />
        <button className="student-logout" title="Logout" aria-label="Logout" onClick={async () => { await signOut(); window.location.assign('/'); }}><LogOut size={17} /><span>Logout</span></button>
      </div>
    </aside>
    <div className="student-workspace">
      <header className="student-topbar"><div><span className="section-label">Coriander School · Student portal</span><b>{title}</b></div><ProfileAvatar fullName={fullName} profilePicture={user?.profilePicture} className="user-avatar" /></header>
    <main className="student-content">
      <div className="dashboard-heading">
        <div><div className="section-label">{title}</div><h1>{activeView === 'overview' ? `Welcome, ${fullName.split(' ')[0]}.` : title}</h1><p>{activeView === 'overview' ? 'Your student information and admission record.' : description}</p></div>
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {notice && <div className="notice success" role="status">{notice}</div>}
      {activeView === 'announcements' ? <AnnouncementInbox />
        : activeView === 'parents' ? <ParentManagement onClose={() => setActiveView('overview')} />
        : busy ? <div className="empty-state">Loading your student record…</div> : student && dashboard
          ? <>
          {activeView === 'overview' && <>
          <section className="data-panel">
            <div className="panel-heading"><div><div className="section-label">Student information</div><h2>Your profile</h2></div><span className="count-pill">{student.admissionNumber}</span></div>
            <div className="student-info-grid">
              <div><span>Full name</span><b>{fullName}</b></div>
              <div><span>Registration number</span><b>{student.admissionNumber}</b></div>
              <div><span>Division and class</span><b>{student.division} · {student.className}</b></div>
              <div><span>Date of birth</span><b>{student.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString() : 'Not recorded'}</b></div>
              <div><span>Gender</span><b>{student.gender}</b></div>
              <div><span>Admission date</span><b>{new Date(student.admissionDate).toLocaleDateString()}</b></div>
            </div>
          </section>

          <section className="data-panel">
            <div className="panel-heading"><div><div className="section-label">Entrance examination</div><h2>Admission results</h2></div></div>
            {!dashboard.admissions.length ? <p className="empty-state">No admission exam results are linked to this student profile.</p>
              : <div className="table-scroll"><table><thead><tr><th>Session</th><th>Exam number</th><th>Score</th><th>Admission decision</th></tr></thead><tbody>
                {dashboard.admissions.map((admission) => <tr key={`${admission.year}-${admission.examNumber}`}>
                  <td>{admission.year}</td>
                  <td>{admission.examNumber}</td>
                  <td>{admission.examScore === undefined ? 'Not recorded' : `${admission.examScore} / ${admission.maxScore}`}</td>
                  <td>{!admission.admissionReleasedAt ? 'In progress' : admission.qualificationStatus === 'qualified' ? 'Admitted' : 'Not admitted'}</td>
                </tr>)}
              </tbody></table></div>}
          </section>
          </>}

          {activeView === 'results' && <section className="data-panel">
            <div className="panel-heading"><div><div className="section-label">Academic performance</div><h2>Course results</h2></div></div>
            <div className="student-performance-summary">
              <div><span>Overall average</span><b>{dashboard.academicPerformance.averageScore === null ? '—' : `${dashboard.academicPerformance.averageScore}%`}</b></div>
              <div><span>Courses with scores</span><b>{dashboard.academicPerformance.scoredCourseCount}</b></div>
              <div><span>Courses registered</span><b>{dashboard.academicPerformance.registeredCourseCount}</b></div>
            </div>
            {!dashboard.courseRegistrations.length ? <p className="empty-state">You haven’t registered for any courses yet.</p>
              : <div className="table-scroll"><table><thead><tr><th>Academic year</th><th>Term</th><th>Course</th><th>Score</th></tr></thead><tbody>
                {dashboard.courseRegistrations.map((registration) => <tr key={registration.id}>
                  <td>{registration.course.academicYear}</td>
                  <td>{termName(registration.course.term)}</td>
                  <td><b>{registration.course.code}</b> · {registration.course.name}</td>
                  <td>{registration.score === undefined ? 'Pending' : `${registration.score}%`}</td>
                </tr>)}
              </tbody></table></div>}
          </section>}

          {activeView === 'registration' && <section className="data-panel">
            <div className="panel-heading"><div><div className="section-label">Course registration</div><h2>Courses available to your class</h2></div></div>
            {!dashboard.availableCourses.length ? <p className="empty-state">There are no open course registrations for your class right now.</p>
              : <div className="student-course-list">{dashboard.availableCourses.map((course) => <article className="student-course-card" key={course.id}>
                <div><b>{course.code} · {course.name}</b><span>{course.academicYear} · {termName(course.term)}</span></div>
                <button className="button button-outline" disabled={Boolean(registeringCourseId)} onClick={() => void registerForCourse(course.id)}>
                  {registeringCourseId === course.id ? 'Registering…' : 'Register'}
                </button>
              </article>)}</div>}
          </section>}
          </>
          : <section className="data-panel"><p className="empty-state">We couldn’t find an active student profile for this account.</p></section>}
    </main>
    </div>
  </div>;
}
