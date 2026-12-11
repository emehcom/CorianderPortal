import { useEffect, useState } from 'react';
import { CreditCard, Inbox, LayoutDashboard, LogOut, Megaphone, Menu, PanelLeftClose, PanelLeftOpen, RefreshCw, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Brand from '../../components/common/Brand';
import ThemeToggle from '../../components/common/ThemeToggle';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { ParentDashboardData, ParentFeeSchedule, ParentStudentDetails } from '../../types';
import AnnouncementInbox from '../../components/common/AnnouncementInbox';
import ProfileAvatar from '../../components/common/ProfileAvatar';

function formatMoney(amountKobo: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

function termName(term: string) {
  return term.replace('term', 'Term ');
}

export default function ParentDashboard() {
  const { user, signOut } = useAuth();
  const [activeView, setActiveView] = useState<'overview' | 'fees' | 'requests' | 'announcements'>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dashboard, setDashboard] = useState<ParentDashboardData | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [details, setDetails] = useState<ParentStudentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadDashboard = async () => {
    setError('');
    try {
      const { data } = await api.get<ApiResponse<ParentDashboardData>>('/parent/dashboard');
      setDashboard(data.data);
      if (!data.data.students.some((student) => student.id === selectedStudentId)) {
        setSelectedStudentId(data.data.students[0]?.id ?? '');
      }
      return true;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      return false;
    } finally {
      setLoading(false);
    }
  };

  const loadStudentDetails = async (studentId: string) => {
    setDetailsLoading(true);
    setError('');
    try {
      const { data } = await api.get<ApiResponse<ParentStudentDetails>>(`/parent/students/${studentId}`);
      setDetails(data.data);
      setAmountDrafts(Object.fromEntries(data.data.fees.map((fee) => [
        fee.id,
        fee.payableKobo ? (fee.payableKobo / 100).toFixed(2) : '',
      ])));
    } catch (requestError) {
      setDetails(null);
      setError(getErrorMessage(requestError));
    } finally {
      setDetailsLoading(false);
    }
  };

  useEffect(() => { void loadDashboard(); }, []);
  useEffect(() => {
    if (selectedStudentId) void loadStudentDetails(selectedStudentId);
    else setDetails(null);
  }, [selectedStudentId]);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const reference = query.get('reference') || query.get('trxref');
    if (!reference) return;
    window.history.replaceState({}, '', window.location.pathname);
    setActiveView('fees');
    void verifyPayment(reference, true);
  }, []);

  const verifyPayment = async (reference: string, fromCheckout = false) => {
    setError('');
    setNotice('');
    setBusyAction(reference);
    try {
      const { data } = await api.post<ApiResponse<{ status: string }>>(`/parent/payments/${encodeURIComponent(reference)}/verify`, {});
      setNotice(data.data.status === 'paid'
        ? 'Payment confirmed.'
        : data.data.status === 'failed' ? 'Payment failed. You can try again.' : 'Payment has not completed yet.');
      if (selectedStudentId) await loadStudentDetails(selectedStudentId);
      if (fromCheckout) await loadDashboard();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusyAction('');
    }
  };

  const respondToRequest = async (requestId: string, decision: 'accept' | 'decline') => {
    setBusyAction(requestId);
    setError('');
    setNotice('');
    try {
      await api.patch(`/parent/requests/${requestId}`, { decision });
      if (await loadDashboard()) {
        setNotice(decision === 'accept' ? 'Student added to your parent dashboard.' : 'Student request declined.');
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusyAction('');
    }
  };

  const startPayment = async (fee: ParentFeeSchedule) => {
    const rawAmount = amountDrafts[fee.id] ?? '';
    if (!/^\d+(\.\d{1,2})?$/.test(rawAmount)) {
      setError('Enter a valid payment amount with up to two decimal places.');
      return;
    }
    const amountKobo = Math.round(Number(rawAmount) * 100);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0 || amountKobo > fee.payableKobo) {
      setError(`Payment must be greater than zero and no more than ${formatMoney(fee.payableKobo)}.`);
      return;
    }
    if (!selectedStudentId) return;

    setBusyAction(fee.id);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post<ApiResponse<{ authorizationUrl: string }>>(
        `/parent/students/${selectedStudentId}/fees/${fee.id}/payments`,
        { amountKobo },
      );
      window.location.assign(data.data.authorizationUrl);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setBusyAction('');
    }
  };

  const fullName = user?.fullName ?? '';
  const selectedStudent = dashboard?.students.find((student) => student.id === selectedStudentId);
  const viewCopy = {
    overview: ['Parent overview', 'Review student progress and account details.'],
    fees: ['Fees', 'Review school-fee balances and manage payments.'],
    requests: ['Requests', 'Respond to requests from students.'],
    announcements: ['Announcement', 'View school announcements and manage push notifications.'],
  } as const;
  const [title, description] = viewCopy[activeView];

  return <div className={`dashboard-page parent-dashboard parent-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="parent-sidebar" id="parent-sidebar">
      <div className="parent-sidebar-brand">
        <Brand detail="PARENT PORTAL" />
        <button
          className="parent-sidebar-toggle"
          type="button"
          aria-label={sidebarCollapsed ? 'Expand parent sidebar' : 'Collapse parent sidebar'}
          aria-expanded={!sidebarCollapsed}
          aria-controls="parent-sidebar"
          title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        >
          <span className="parent-toggle-desktop">{sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</span>
          <span className="parent-toggle-mobile">{sidebarCollapsed ? <Menu size={19} /> : <PanelLeftClose size={18} />}</span>
        </button>
      </div>
      <div className="parent-menu-label">Parent portal</div>
      <nav className="parent-menu" aria-label="Parent menu">
        <button title="Parent overview" className={activeView === 'overview' ? 'active' : ''} aria-current={activeView === 'overview' ? 'page' : undefined} onClick={() => setActiveView('overview')}><LayoutDashboard size={18} /><span>Parent overview</span></button>
        <button title="Fees" className={activeView === 'fees' ? 'active' : ''} aria-current={activeView === 'fees' ? 'page' : undefined} onClick={() => setActiveView('fees')}><CreditCard size={18} /><span>Fees</span></button>
        <button title="Requests" className={activeView === 'requests' ? 'active' : ''} aria-current={activeView === 'requests' ? 'page' : undefined} onClick={() => setActiveView('requests')}><Inbox size={18} /><span>Requests</span></button>
        <button title="Announcement" className={activeView === 'announcements' ? 'active' : ''} aria-current={activeView === 'announcements' ? 'page' : undefined} onClick={() => setActiveView('announcements')}><Megaphone size={18} /><span>Announcement</span></button>
      </nav>
      <div className="parent-sidebar-footer">
        <div className="parent-sidebar-user"><ProfileAvatar fullName={fullName} profilePicture={user?.profilePicture} className="user-avatar" /><div><b>{fullName}</b><small>Parent</small></div></div>
        <ThemeToggle />
        <button className="parent-logout" title="Logout" aria-label="Logout" onClick={async () => { await signOut(); window.location.assign('/'); }}><LogOut size={17} /><span>Logout</span></button>
      </div>
    </aside>
    <div className="parent-workspace">
      <header className="parent-topbar"><div><span className="section-label">Coriander School · Parent portal</span><b>{title}</b></div><div className="parent-topbar-actions"><button className="icon-button" aria-label="Refresh dashboard" onClick={() => void loadDashboard()}><RefreshCw size={17} /></button><ProfileAvatar fullName={fullName} profilePicture={user?.profilePicture} className="user-avatar" /></div></header>
    <main className="parent-content">
      <div className="dashboard-heading">
        <div><div className="section-label">{title}</div><h1>{activeView === 'overview' ? `Welcome, ${fullName.split(' ')[0]}.` : title}</h1><p>{activeView === 'overview' ? 'Review linked student accounts and academic progress.' : description}</p></div>
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {notice && <div className="notice success" role="status">{notice}</div>}

      {activeView === 'announcements' ? <AnnouncementInbox />
        : loading ? <section className="data-panel"><p className="empty-state">Loading your parent dashboard…</p></section>
        : <>
          {activeView === 'requests' ? <section className="data-panel">
            <div className="panel-heading"><div><div className="section-label">Parent requests</div><h2>Requests from students</h2></div><span className="count-pill">{dashboard?.requests.length ?? 0}</span></div>
            {dashboard?.requests.length ? <div className="parent-request-list">{dashboard.requests.map((request) => <article className="parent-request-row" key={request.id}>
              <div><b>{request.fullName}</b><span>Request from {request.registrationNumber} · {request.division} · {request.className}</span></div>
              <div className="parent-request-actions">
                <button className="button button-primary" disabled={Boolean(busyAction)} onClick={() => void respondToRequest(request.id, 'accept')}>{busyAction === request.id ? 'Saving…' : 'Accept request'}</button>
                <button className="button button-outline" disabled={Boolean(busyAction)} onClick={() => void respondToRequest(request.id, 'decline')}>Decline</button>
              </div>
            </article>)}</div> : <p className="empty-state">No student requests to review.</p>}
          </section> : <>

          <section className="data-panel">
            <div className="panel-heading"><div><div className="section-label">Your students</div><h2>Student accounts</h2></div><span className="count-pill">{dashboard?.students.length ?? 0}</span></div>
            {!dashboard?.students.length ? <p className="empty-state">No students are linked yet. Student requests will appear here for your approval.</p>
              : <div className="parent-student-list">{dashboard.students.map((student) => <button
                type="button"
                key={student.id}
                className={`parent-student-option${selectedStudentId === student.id ? ' selected' : ''}`}
                aria-pressed={selectedStudentId === student.id}
                onClick={() => setSelectedStudentId(student.id)}
              >
                <span className="parent-student-avatar"><Users size={17} /></span>
                <span><b>{student.fullName}</b><small>{student.registrationNumber} · {student.division} · {student.className}</small></span>
              </button>)}</div>}
          </section>

          {selectedStudent && detailsLoading ? <section className="data-panel"><p className="empty-state">Loading {selectedStudent.fullName}’s details…</p></section>
            : selectedStudent && details ? <>
              {activeView === 'overview' && <>
              <section className="data-panel">
                <div className="panel-heading"><div><div className="section-label">Student information</div><h2>{selectedStudent.fullName}</h2></div><span className="count-pill">{details.student.admissionNumber}</span></div>
                <div className="student-info-grid">
                  <div><span>Registration number</span><b>{details.student.admissionNumber}</b></div>
                  <div><span>Division and class</span><b>{details.student.division} · {details.student.className}</b></div>
                  <div><span>Date of birth</span><b>{details.student.dateOfBirth ? new Date(details.student.dateOfBirth).toLocaleDateString() : 'Not recorded'}</b></div>
                </div>
              </section>

              <section className="data-panel">
                <div className="panel-heading"><div><div className="section-label">Entrance examination</div><h2>Admission results</h2></div></div>
                {!details.admissions.length ? <p className="empty-state">No entrance exam results are linked to this student.</p>
                  : <div className="table-scroll"><table><thead><tr><th>Session</th><th>Exam number</th><th>Score</th><th>Decision</th></tr></thead><tbody>
                    {details.admissions.map((admission) => <tr key={`${admission.year}-${admission.examNumber}`}>
                      <td>{admission.year}</td><td>{admission.examNumber}</td>
                      <td>{admission.examScore === undefined ? 'Not recorded' : `${admission.examScore} / ${admission.maxScore}`}</td>
                      <td>{!admission.admissionReleasedAt ? 'In progress' : admission.qualificationStatus === 'qualified' ? 'Admitted' : 'No admission'}</td>
                    </tr>)}
                  </tbody></table></div>}
              </section>

              <section className="data-panel">
                <div className="panel-heading"><div><div className="section-label">Academic performance</div><h2>Progress at a glance</h2></div></div>
                <div className="student-performance-summary">
                  <div><span>Overall average</span><b>{details.academicPerformance.averageScore === null ? '—' : `${details.academicPerformance.averageScore}%`}</b></div>
                  <div><span>Courses with scores</span><b>{details.academicPerformance.scoredCourseCount}</b></div>
                  <div><span>Courses registered</span><b>{details.academicPerformance.registeredCourseCount}</b></div>
                </div>
                {!details.academicPerformance.terms.length ? <p className="empty-state">Academic results will appear here when course scores are recorded.</p>
                  : <div className="table-scroll"><table><thead><tr><th>Academic year</th><th>Term</th><th>Courses scored</th><th>Average</th></tr></thead><tbody>
                    {details.academicPerformance.terms.map((term) => <tr key={`${term.academicYear}-${term.term}`}>
                      <td>{term.academicYear}</td><td>{termName(term.term)}</td><td>{term.scoredCourseCount} / {term.registeredCourseCount}</td>
                      <td>{term.averageScore === null ? 'Pending' : `${term.averageScore}%`}</td>
                    </tr>)}
                  </tbody></table></div>}
                {details.courseRegistrations.length > 0 && <div className="table-scroll"><table><thead><tr><th>Year</th><th>Term</th><th>Course</th><th>Score</th></tr></thead><tbody>
                  {details.courseRegistrations.map((registration) => <tr key={registration.id}>
                    <td>{registration.course.academicYear}</td><td>{termName(registration.course.term)}</td>
                    <td><b>{registration.course.code}</b> · {registration.course.name}</td>
                    <td>{registration.score === undefined ? 'Pending' : `${registration.score}%`}</td>
                  </tr>)}
                </tbody></table></div>}
              </section>
              </>}

              {activeView === 'fees' &&
              <section className="data-panel">
                <div className="panel-heading"><div><div className="section-label">School fees</div><h2>Fees and payments</h2></div></div>
                {!details.fees.length ? <p className="empty-state">No fee schedules have been set for this student’s class.</p>
                  : <div className="parent-fee-list">{details.fees.map((fee) => <article className="parent-fee-card" key={fee.id}>
                    <div className="parent-fee-heading">
                      <div><b>{fee.name}</b><span>{fee.academicYear} · {termName(fee.term)}{fee.description ? ` · ${fee.description}` : ''}</span></div>
                      <span className={`status ${fee.balanceKobo ? 'status-pending' : 'status-accepted'}`}>
                        {fee.balanceKobo ? fee.pendingKobo ? 'Payment pending' : 'Balance due' : 'Paid'}
                      </span>
                    </div>
                    <div className="parent-fee-summary">
                      <div><span>Total</span><b>{formatMoney(fee.amountKobo)}</b></div>
                      <div><span>Paid</span><b>{formatMoney(fee.paidKobo)}</b></div>
                      <div><span>Balance</span><b>{formatMoney(fee.balanceKobo)}</b></div>
                    </div>
                    {fee.pendingKobo > 0 && <p className="parent-fee-pending">Awaiting confirmation: {formatMoney(fee.pendingKobo)}</p>}
                    {fee.payments.length > 0 && <div className="parent-payment-history">{fee.payments.map((payment) => <div className="parent-payment-row" key={payment.reference}>
                      <span>{formatMoney(payment.amountKobo)} · {new Date(payment.createdAt).toLocaleDateString()}</span>
                      <span className={`status status-${payment.status}`}>{payment.status}</span>
                      {payment.status === 'pending' && <>
                        {payment.authorizationUrl.startsWith('https://checkout.paystack.com/') && <button className="small-action" onClick={() => window.location.assign(payment.authorizationUrl)}>Continue checkout</button>}
                        <button className="small-action" disabled={Boolean(busyAction)} onClick={() => void verifyPayment(payment.reference)}>Check payment</button>
                      </>}
                    </div>)}</div>}
                    {fee.active && fee.payableKobo > 0 && fee.pendingKobo === 0 && details.paymentsEnabled && <div className="parent-pay-action">
                      <label className="field"><span>Amount to pay (NGN)</span><input type="number" min="0.01" step="0.01" max={fee.payableKobo / 100} value={amountDrafts[fee.id] ?? ''} onChange={(event) => setAmountDrafts({ ...amountDrafts, [fee.id]: event.target.value })} /></label>
                      <button className="button button-primary" disabled={Boolean(busyAction)} onClick={() => void startPayment(fee)}>
                        {busyAction === fee.id ? 'Opening checkout…' : 'Pay with Paystack'}
                      </button>
                    </div>}
                    {fee.active && fee.payableKobo > 0 && !details.paymentsEnabled && <p className="parent-fee-pending">Online payments are not configured. Contact the school office.</p>}
                  </article>)}</div>}
              </section>
              }
            </> : null}
          </>}
        </>}
    </main>
    </div>
  </div>;
}
