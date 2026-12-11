import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarCheck, KeyRound, LayoutDashboard, LogOut, Megaphone, Menu, PanelLeftClose, PanelLeftOpen, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Brand from '../../components/common/Brand';
import ThemeToggle from '../../components/common/ThemeToggle';
import AnnouncementInbox from '../../components/common/AnnouncementInbox';
import StaffAttendance from './StaffAttendance';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import ProfileAvatar from '../../components/common/ProfileAvatar';

interface StaffRegistration {
  id: string;
  student: {
    registrationNumber: string;
    fullName: string;
  };
  score?: number;
}

interface StaffCourse {
  id: string;
  academicYear: string;
  term: string;
  code: string;
  name: string;
  division: string;
  className: string;
  registrationOpen: boolean;
  examCompletedAt?: string | null;
  resultsReleasedAt?: string | null;
  registrations: StaffRegistration[];
}

interface StaffDashboardData {
  position: 'teacher' | 'principal';
  courses: StaffCourse[];
}

function termName(term: string) {
  return term.replace('term', 'Term ');
}

export default function StaffDashboard() {
  const { user, signOut } = useAuth();
  const [dashboard, setDashboard] = useState<StaffDashboardData | null>(null);
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [showAnnouncements, setShowAnnouncements] = useState(false);
  const [showAttendance, setShowAttendance] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  const load = async () => {
    setError('');
    try {
      const { data } = await api.get<ApiResponse<StaffDashboardData>>('/staff/dashboard');
      setDashboard(data.data);
      setScoreDrafts(Object.fromEntries(data.data.courses.flatMap((course) => course.registrations.map((registration) => [
        registration.id,
        registration.score === undefined ? '' : String(registration.score),
      ]))));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const updateCourse = (courseId: string, update: (course: StaffCourse) => StaffCourse) => {
    setDashboard((current) => current && ({
      ...current,
      courses: current.courses.map((course) => course.id === courseId ? update(course) : course),
    }));
  };

  const markExamCompleted = async (course: StaffCourse) => {
    setError('');
    setNotice('');
    setBusyAction(course.id);
    try {
      const { data } = await api.patch<ApiResponse<{ course: { examCompletedAt: string; registrationOpen: boolean } }>>(
        `/staff/courses/${course.id}/exam-completed`,
        {},
      );
      updateCourse(course.id, (current) => ({
        ...current,
        examCompletedAt: data.data.course.examCompletedAt,
        registrationOpen: data.data.course.registrationOpen,
      }));
      setNotice(`${course.code} exam marked complete. Course registration is now closed.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusyAction('');
    }
  };

  const saveScore = async (course: StaffCourse, registration: StaffRegistration) => {
    const rawScore = scoreDrafts[registration.id] ?? '';
    const score = Number(rawScore);
    if (!rawScore.trim() || !Number.isFinite(score) || score < 0 || score > 100) {
      setError('Enter a course result between 0 and 100.');
      return;
    }
    setError('');
    setNotice('');
    setBusyAction(registration.id);
    try {
      await api.patch(`/staff/courses/${course.id}/registrations/${registration.id}`, { score });
      updateCourse(course.id, (current) => ({
        ...current,
        registrations: current.registrations.map((item) => item.id === registration.id ? { ...item, score } : item),
      }));
      setNotice(`Result saved for ${registration.student.fullName}.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusyAction('');
    }
  };

  const releaseResults = async (course: StaffCourse) => {
    setError('');
    setNotice('');
    setBusyAction(course.id);
    try {
      const { data } = await api.post<ApiResponse<{ course: { resultsReleasedAt: string } }>>(
        `/staff/courses/${course.id}/results/release`,
        {},
      );
      updateCourse(course.id, (current) => ({ ...current, resultsReleasedAt: data.data.course.resultsReleasedAt }));
      setNotice(`${course.code} results released to students and parents.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusyAction('');
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    if (passwordForm.newPassword.length < 10) {
      setError('The new password must be at least 10 characters.');
      return;
    }

    setBusyAction('password');
    try {
      await api.patch('/auth/password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setNotice('Password changed successfully.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusyAction('');
    }
  };

  const fullName = user?.fullName ?? '';
  const position = dashboard?.position ?? user?.role ?? 'Staff';
  const activeSection = showAnnouncements ? 'announcements' : showAttendance ? 'attendance' : showPasswordForm ? 'password' : 'courses';

  return <div className={`dashboard-page staff-dashboard staff-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="staff-sidebar" id="staff-sidebar">
      <div className="staff-sidebar-brand">
        <Brand detail="STAFF PORTAL" />
        <button className="staff-sidebar-toggle" type="button" aria-label={sidebarCollapsed ? 'Expand staff sidebar' : 'Collapse staff sidebar'} aria-expanded={!sidebarCollapsed} aria-controls="staff-sidebar" title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
          <span className="staff-toggle-desktop">{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</span>
          <span className="staff-toggle-mobile">{sidebarCollapsed ? <Menu size={19} /> : <PanelLeftClose size={18} />}</span>
        </button>
      </div>
      <div className="staff-menu-label">Staff portal</div>
      <nav className="staff-menu" aria-label="Staff menu">
        <button title="My courses" className={activeSection === 'courses' ? 'active' : ''} aria-current={activeSection === 'courses' ? 'page' : undefined} onClick={() => { setShowAnnouncements(false); setShowAttendance(false); setShowPasswordForm(false); }}><LayoutDashboard size={18} /><span>My courses</span></button>
        {Boolean(dashboard?.courses.some((course) => course.className.trim())) && <button title="Attendance" className={activeSection === 'attendance' ? 'active' : ''} aria-current={activeSection === 'attendance' ? 'page' : undefined} onClick={() => { setShowAnnouncements(false); setShowPasswordForm(false); setShowAttendance(true); }}><CalendarCheck size={18} /><span>Attendance</span></button>}
        <button title="Announcement" className={activeSection === 'announcements' ? 'active' : ''} aria-current={activeSection === 'announcements' ? 'page' : undefined} onClick={() => { setShowAnnouncements(true); setShowAttendance(false); setShowPasswordForm(false); }}><Megaphone size={18} /><span>Announcement</span></button>
        <button title="Change password" className={activeSection === 'password' ? 'active' : ''} aria-current={activeSection === 'password' ? 'page' : undefined} onClick={() => { setShowAnnouncements(false); setShowAttendance(false); setShowPasswordForm(true); }}><KeyRound size={18} /><span>Change password</span></button>
      </nav>
      <div className="staff-sidebar-footer">
        <div className="staff-sidebar-user"><ProfileAvatar fullName={fullName} profilePicture={user?.profilePicture} className="user-avatar" /><div><b>{fullName}</b><small>{position}</small></div></div>
        <ThemeToggle />
        <button className="staff-logout" title="Logout" aria-label="Logout" onClick={async () => { await signOut(); window.location.assign('/'); }}><LogOut size={17} /><span>Logout</span></button>
      </div>
    </aside>
    <div className="staff-workspace">
    <header className="staff-topbar"><div><span className="section-label">Coriander School · Staff portal</span><b>{showAnnouncements ? 'Announcement' : showAttendance ? 'Attendance' : showPasswordForm ? 'Change password' : 'My courses'}</b></div><ProfileAvatar fullName={fullName} profilePicture={user?.profilePicture} className="user-avatar" /></header>
    <main className="dashboard-main">
      <div className="dashboard-heading">
        <div><div className="section-label">Staff portal · {position}</div><h1>{showAnnouncements || showAttendance || showPasswordForm ? (showAnnouncements ? 'Announcement' : showAttendance ? 'Attendance' : 'Change password') : `Welcome, ${fullName.split(' ')[0]}.`}</h1>
          <p>{showAnnouncements ? 'View school announcements and manage push notifications.' : showAttendance ? 'Take attendance for classes linked to your assigned courses.' : showPasswordForm ? 'Set a new password for your staff account.' : 'Review your assigned courses, student registrations, and results.'}</p>
        </div>
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {notice && <div className="notice success" role="status">{notice}</div>}

      {showAnnouncements ? <AnnouncementInbox />
        : showAttendance ? <StaffAttendance courses={dashboard?.courses ?? []} />
        : showPasswordForm ? <section className="data-panel">
        <div className="panel-heading"><div><div className="section-label">Account security</div><h2>Update your password</h2></div></div>
        <form className="form staff-password-form" onSubmit={(event) => void changePassword(event)}>
          <label className="field"><span>Current password</span><input required type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })} /></label>
          <label className="field"><span>New password</span><input required type="password" autoComplete="new-password" minLength={10} value={passwordForm.newPassword} onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })} /></label>
          <label className="field"><span>Confirm new password</span><input required type="password" autoComplete="new-password" minLength={10} value={passwordForm.confirmPassword} onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })} /></label>
          <button className="button button-primary" disabled={busyAction === 'password'}>{busyAction === 'password' ? 'Saving…' : 'Save new password'}</button>
        </form>
      </section> : loading ? <p className="empty-state">Loading your assigned courses…</p>
        : !dashboard?.courses.length ? <section className="data-panel"><p className="empty-state">No courses are assigned to your staff account. Contact the administrator.</p></section>
          : dashboard.courses.map((course) => {
            const allScoresRecorded = course.registrations.length > 0
              && course.registrations.every((registration) => registration.score !== undefined);
            return <section className="data-panel staff-course-panel" key={course.id}>
              <div className="panel-heading">
                <div><div className="section-label">{course.academicYear} · {termName(course.term)} · {course.division} · {course.className}</div><h2>{course.code} · {course.name}</h2></div>
                <span className="count-pill"><Users size={14} /> {course.registrations.length} students</span>
              </div>
              {!course.examCompletedAt ? <div className="staff-course-action">
                <p>{course.registrationOpen ? 'Marking the exam complete will close course registration.' : 'Registration is closed. Mark the course exam complete to enter results.'}</p>
                <button className="button button-primary" disabled={Boolean(busyAction)} onClick={() => void markExamCompleted(course)}>
                  {busyAction === course.id ? 'Saving…' : 'Mark exam completed'}
                </button>
              </div> : course.resultsReleasedAt ? <p className="staff-results-released" role="status">Results released {new Date(course.resultsReleasedAt).toLocaleDateString()}.</p>
                : <>
                  {!course.registrations.length ? <p className="empty-state">No students are registered for this course.</p>
                    : <div className="table-scroll"><table><thead><tr><th>Student</th><th>Registration number</th><th>Result / 100</th><th></th></tr></thead><tbody>
                      {course.registrations.map((registration) => <tr key={registration.id}>
                        <td>{registration.student.fullName}</td>
                        <td>{registration.student.registrationNumber}</td>
                        <td><input className="score-input" type="number" min="0" max="100" aria-label={`Result for ${registration.student.registrationNumber}`} value={scoreDrafts[registration.id] ?? ''} onChange={(event) => setScoreDrafts({ ...scoreDrafts, [registration.id]: event.target.value })} /></td>
                        <td><button type="button" className="small-action" disabled={Boolean(busyAction) || (scoreDrafts[registration.id] ?? '') === (registration.score === undefined ? '' : String(registration.score))} onClick={() => void saveScore(course, registration)}>Save result</button></td>
                      </tr>)}
                    </tbody></table></div>}
                  <div className="staff-course-action">
                    <p>Save a result for every registered student before publishing. Students and parents will only see results after release.</p>
                    <button className="button button-primary" disabled={Boolean(busyAction) || !allScoresRecorded} onClick={() => void releaseResults(course)}>
                      {busyAction === course.id ? 'Publishing…' : 'Release results'}
                    </button>
                  </div>
                </>}
            </section>;
          })}
    </main>
    </div>
  </div>;
}
