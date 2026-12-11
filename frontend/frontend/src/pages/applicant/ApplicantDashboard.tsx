import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList, LogOut, Megaphone, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { ApplicantAdmission } from '../../types';
import Brand from '../../components/common/Brand';
import ThemeToggle from '../../components/common/ThemeToggle';
import AnnouncementInbox from '../../components/common/AnnouncementInbox';
import ProfileAvatar from '../../components/common/ProfileAvatar';

export default function ApplicantDashboard() {
  const { user, signOut, refresh } = useAuth();
  const navigate = useNavigate();
  const [applications, setApplications] = useState<ApplicantAdmission[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [activatingAdmissionId, setActivatingAdmissionId] = useState('');
  const [activeView, setActiveView] = useState<'application' | 'announcements'>('application');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    api.get<ApiResponse<{ applications: ApplicantAdmission[] }>>('/applicant/dashboard')
      .then(({ data }) => setApplications(data.data.applications))
      .catch((requestError: unknown) => setError(getErrorMessage(requestError)))
      .finally(() => setBusy(false));
  }, []);

  const proceedToSchool = async (admissionId: string) => {
    setError('');
    setActivatingAdmissionId(admissionId);
    try {
      await api.post('/applicant/proceed-to-school', { admissionId });
      await refresh();
      navigate('/portal');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setActivatingAdmissionId('');
    }
  };

  return <div className={`dashboard-page applicant-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="applicant-sidebar" id="applicant-sidebar">
      <div className="applicant-sidebar-brand">
        <Brand detail="ADMISSIONS PORTAL" />
        <button className="applicant-sidebar-toggle" type="button" aria-label={sidebarCollapsed ? 'Expand applicant sidebar' : 'Collapse applicant sidebar'} aria-expanded={!sidebarCollapsed} aria-controls="applicant-sidebar" title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
          <span className="applicant-toggle-desktop">{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</span>
          <span className="applicant-toggle-mobile">{sidebarCollapsed ? <Menu size={19} /> : <PanelLeftClose size={18} />}</span>
        </button>
      </div>
      <div className="applicant-menu-label">Applicant portal</div>
      <nav className="applicant-menu" aria-label="Applicant menu">
        <button title="Admission application" className={activeView === 'application' ? 'active' : ''} aria-current={activeView === 'application' ? 'page' : undefined} onClick={() => setActiveView('application')}><ClipboardList size={18} /><span>Application</span></button>
        <button title="Announcement" className={activeView === 'announcements' ? 'active' : ''} aria-current={activeView === 'announcements' ? 'page' : undefined} onClick={() => setActiveView('announcements')}><Megaphone size={18} /><span>Announcement</span></button>
      </nav>
      <div className="applicant-sidebar-footer">
        <div className="applicant-sidebar-user"><ProfileAvatar fullName={user?.fullName ?? ''} profilePicture={user?.profilePicture} className="user-avatar" /><div><b>{user?.fullName}</b><small>Applicant</small></div></div>
        <ThemeToggle />
        <button className="applicant-logout" title="Logout" aria-label="Logout" onClick={async () => { await signOut(); window.location.assign('/'); }}><LogOut size={17} /><span>Logout</span></button>
      </div>
    </aside>
    <div className="applicant-workspace">
    <header className="applicant-topbar"><div><span className="section-label">Coriander School · Applicant portal</span><b>{activeView === 'announcements' ? 'Announcement' : 'Admission application'}</b></div><ProfileAvatar fullName={user?.fullName ?? ''} profilePicture={user?.profilePicture} className="user-avatar" /></header>
    <main className="dashboard-main">
      {activeView === 'announcements'
        ? <AnnouncementInbox />
        : <>
      <div className="dashboard-heading"><div><div className="section-label">Applicant dashboard</div><h1>Welcome, {user?.fullName.split(' ')[0]}.</h1><p>Your exam details and admission progress.</p></div></div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {busy ? <div className="empty-state">Loading your application…</div> : applications.length === 0
        ? <section className="data-panel"><p className="empty-state">No admission application is linked to this account. <Link to="/apply">Start an application</Link></p></section>
        : <div className="applicant-cards">{applications.map((application) => {
          const examCompleted = application.session.status === 'exam_completed' || application.session.status === 'closed';
          const admissionLabel = !application.admissionReleased
            ? 'admission pending'
            : application.qualificationStatus === 'qualified' ? 'qualified' : 'No admission';
          return <section className="data-panel applicant-card" key={application.id}>
            <div className="applicant-card-top"><div><div className="section-label">{application.session.year} entrance examination</div><h2>{application.applicant.firstName} {application.applicant.lastName}</h2></div><span className={`status status-${application.admissionReleased ? application.qualificationStatus : 'pending'}`}>{admissionLabel}</span></div>
            <div className="exam-number"><span>Examination number</span><strong>{application.examNumber}</strong></div>
            <p className="admission-message">{application.message}</p>
            {application.canProceed && application.registrationNumber && <>
              <div className="exam-number"><span>Student registration number</span><strong>{application.registrationNumber}</strong></div>
              <p className="admission-message">Congratulations! Your admission has been offered. Activate your student account to continue.</p>
              <button
                className="button button-primary"
                disabled={Boolean(activatingAdmissionId)}
                onClick={() => void proceedToSchool(application.id)}
              >
                {activatingAdmissionId === application.id ? 'Opening student account…' : 'Proceed to school'}
              </button>
            </>}
            <div className="applicant-details">
              <div><span>Exam schedule</span><b>{application.session.examDateTime ? new Date(application.session.examDateTime).toLocaleString() : 'To be announced'}</b></div>
              <div><span>Duration</span><b>{application.session.examDurationMinutes} minutes</b></div>
              {application.session.examLocation && <div><span>Exam location</span><b>{application.session.examLocation}</b></div>}
              <div><span>Exam status</span><b>{examCompleted ? 'Exam completed' : 'Upcoming'}</b></div>
              <div><span>Requested class</span><b>{application.requestedClass}</b></div>
            </div>
            {application.examScore !== undefined && <div className="score-result"><div><span>Entrance exam score</span><strong>{application.examScore}</strong></div><small>Result recorded {application.scoreRecordedAt ? new Date(application.scoreRecordedAt).toLocaleDateString() : ''}</small></div>}
          </section>;
        })}</div>}
        </>}
    </main>
    </div>
  </div>;
}
