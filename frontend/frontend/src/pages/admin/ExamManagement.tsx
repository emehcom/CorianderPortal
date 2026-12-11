import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarDays, Check, Clock3, MapPin, Save } from 'lucide-react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { AdmissionSession } from '../../types';

interface SessionApplicant {
  _id: string;
  examNumber: string;
  applicant: { firstName: string; middleName: string; lastName: string };
  requestedDivision: string;
  requestedClass: string;
  examScore?: number;
  qualificationStatus: 'pending' | 'qualified' | 'not_qualified';
  applicantUserId: { fullName: string; email: string };
}

interface Props {
  sessions: AdmissionSession[];
  onReload: () => Promise<boolean>;
  initialSelectedId?: string;
}

function toLocalDateTime(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
    : '';
}

export default function ExamManagement({ sessions, onReload, initialSelectedId = '' }: Props) {
  const [selectedId, setSelectedId] = useState(initialSelectedId);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [applicationStartsAt, setApplicationStartsAt] = useState('');
  const [applicationEndsAt, setApplicationEndsAt] = useState('');
  const [examDateTime, setExamDateTime] = useState('');
  const [examDurationMinutes, setExamDurationMinutes] = useState('120');
  const [examLocation, setExamLocation] = useState('');
  const [applicants, setApplicants] = useState<SessionApplicant[]>([]);
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedSession = useMemo(
    () => sessions.find((session) => session._id === selectedId),
    [sessions, selectedId],
  );
  const windowEditable = Boolean(selectedSession)
    && ['draft', 'application_open'].includes(selectedSession?.status ?? '')
    && !selectedSession?.applicationsClosedAt;
  const scheduleEditable = Boolean(selectedSession)
    && ['draft', 'application_open'].includes(selectedSession?.status ?? '');
  const scoreEditable = selectedSession?.status === 'exam_completed'
    && !selectedSession.admissionReleasedAt;
  const changedScores = applicants.filter(
    (applicant) => draftScores[applicant._id] !== (applicant.examScore === undefined ? '' : String(applicant.examScore)),
  );

  useEffect(() => {
    if (selectedId === 'new') return;
    if (!selectedId) {
      const session = sessions.find((item) => item.status === 'exam_completed')
        || sessions.find((item) => item.status === 'application_open')
        || sessions.find((item) => item.status === 'draft')
        || sessions[0];
      if (session) setSelectedId(session._id);
      else if (!sessions.length) setSelectedId('new');
      return;
    }

    if (!sessions.some((session) => session._id === selectedId)) setSelectedId('');
  }, [selectedId, sessions]);

  useEffect(() => {
    if (selectedSession) {
      setYear(selectedSession.year);
      setApplicationStartsAt(toLocalDateTime(selectedSession.applicationStartsAt));
      setApplicationEndsAt(toLocalDateTime(selectedSession.applicationEndsAt));
      setExamDateTime(toLocalDateTime(selectedSession.examDateTime));
      setExamDurationMinutes(String(selectedSession.examDurationMinutes));
      setExamLocation(selectedSession.examLocation ?? '');
    } else {
      setYear(String(new Date().getFullYear()));
      setApplicationStartsAt('');
      setApplicationEndsAt('');
      setExamDateTime('');
      setExamDurationMinutes('120');
      setExamLocation('');
    }
    setError('');
    setNotice('');
  }, [
    selectedId,
    selectedSession?.applicationStartsAt,
    selectedSession?.applicationEndsAt,
    selectedSession?.examDateTime,
    selectedSession?.examDurationMinutes,
    selectedSession?.examLocation,
  ]);

  useEffect(() => {
    let active = true;
    const loadApplicants = async () => {
      if (!selectedId || selectedId === 'new') {
        setApplicants([]);
        setDraftScores({});
        return;
      }

      setLoadingApplicants(true);
      try {
        const { data } = await api.get<ApiResponse<{ applicants: SessionApplicant[] }>>(`/admission-sessions/${selectedId}/applicants`);
        if (!active) return;
        const loadedApplicants = data.data.applicants;
        setApplicants(loadedApplicants);
        setDraftScores(Object.fromEntries(loadedApplicants.map((applicant) => [
          applicant._id,
          applicant.examScore === undefined ? '' : String(applicant.examScore),
        ])));
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      } finally {
        if (active) setLoadingApplicants(false);
      }
    };

    void loadApplicants();
    return () => { active = false; };
  }, [selectedId, selectedSession?.applicantCount]);

  const createSession = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data } = await api.post<ApiResponse<{ session: AdmissionSession }>>('/admission-sessions', { year });
      if (!await onReload()) {
        setError(`Session ${year} was created, but the list could not be refreshed. Reload the page to continue.`);
        return;
      }
      setSelectedId(data.data.session._id);
      setNotice(`Exam session ${year} created. Save its application window and exam schedule below.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const saveApplicationWindow = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedSession || !windowEditable) return;
    const startsAt = new Date(applicationStartsAt);
    const endsAt = new Date(applicationEndsAt);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) {
      setError('Enter an application end date and time after the start.');
      return;
    }

    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/admission-sessions/${selectedId}`, {
        applicationStartsAt: startsAt.toISOString(),
        applicationEndsAt: endsAt.toISOString(),
      });
      await onReload();
      setNotice('Application window saved. Applicants can apply only between the scheduled times.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const saveExamSchedule = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedSession || !scheduleEditable) return;
    const examDate = new Date(examDateTime);
    const duration = Number(examDurationMinutes);
    if (!Number.isFinite(examDate.getTime())) {
      setError('Enter a valid exam date and time.');
      return;
    }
    if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
      setError('Exam duration must be between 1 and 600 minutes.');
      return;
    }
    if (!examLocation.trim()) {
      setError('Enter the exam location.');
      return;
    }

    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/admission-sessions/${selectedId}`, {
        examDateTime: examDate.toISOString(),
        examDurationMinutes: duration,
        examLocation: examLocation.trim(),
      });
      await onReload();
      setNotice('Exam date, time, duration, and location saved.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const saveScores = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedSession || !scoreEditable || !changedScores.length) return;
    const scores = changedScores.map((applicant) => ({
      admissionId: applicant._id,
      score: Number(draftScores[applicant._id]),
    }));
    if (scores.some((item) => !Number.isFinite(item.score) || item.score < 0 || item.score > selectedSession.maxScore)) {
      setError(`Enter a valid score between 0 and ${selectedSession.maxScore} for each changed applicant.`);
      return;
    }

    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/admission-sessions/${selectedId}/scores`, { scores });
      const { data } = await api.get<ApiResponse<{ applicants: SessionApplicant[] }>>(`/admission-sessions/${selectedId}/applicants`);
      setApplicants(data.data.applicants);
      setDraftScores(Object.fromEntries(data.data.applicants.map((applicant) => [
        applicant._id,
        applicant.examScore === undefined ? '' : String(applicant.examScore),
      ])));
      await onReload();
      setNotice(`Scores saved for ${scores.length} applicant${scores.length === 1 ? '' : 's'}.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const applicationWindowSaved = Boolean(selectedSession?.applicationStartsAt && selectedSession.applicationEndsAt);
  const scheduleSaved = Boolean(selectedSession?.examDateTime && selectedSession.examLocation);

  return <div className="exam-workspace">
    {error && <div className="notice error" role="alert">{error}</div>}
    {notice && <div className="notice success" role="status">{notice}</div>}
    <section className="data-panel">
      <div className="panel-heading"><div><div className="section-label">Exam workspace</div><h2>Exam session and applicant scores</h2></div>
        {selectedSession && <span className={`status status-${selectedSession.status}`}>{selectedSession.status.replace('_', ' ')}</span>}
      </div>
      <div className="exam-session-select">
        <label className="field"><span>Admission session</span><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}><option value="">Choose a session</option><option value="new">Create a new session</option>{sessions.map((session) => <option value={session._id} key={session._id}>{session.year} · {session.status.replace('_', ' ')}</option>)}</select></label>
        {selectedId === 'new' && <form className="exam-create-session" onSubmit={(event) => void createSession(event)}>
          <label className="field"><span>New session year</span><input required pattern="\d{4}" maxLength={4} value={year} onChange={(event) => setYear(event.target.value)} /></label>
          <button className="button button-primary" disabled={busy}>{busy ? 'Creating…' : 'Create exam session'}</button>
        </form>}
      </div>
      {selectedSession && <>
        <div className="exam-configuration-grid">
          <form className="session-form exam-settings-form" onSubmit={(event) => void saveApplicationWindow(event)}>
            <div className="exam-form-title"><CalendarDays size={18} /><div><b>Application time</b><small>Applicants can apply only during this window.</small></div></div>
            <label className="field"><span>Applications open</span><input type="datetime-local" required disabled={!windowEditable} value={applicationStartsAt} onChange={(event) => setApplicationStartsAt(event.target.value)} /></label>
            <label className="field"><span>Applications close</span><input type="datetime-local" required disabled={!windowEditable} value={applicationEndsAt} onChange={(event) => setApplicationEndsAt(event.target.value)} /></label>
            <button className="button button-outline full-width" disabled={busy || !windowEditable}>{busy ? 'Saving…' : 'Save application time'}<Save size={15} /></button>
            {selectedSession.applicationsClosedAt && <small className="setup-hint">Applications were ended early; the window can no longer be changed.</small>}
            {applicationWindowSaved && <small className="setup-hint">Saved: {new Date(selectedSession.applicationStartsAt!).toLocaleString()} – {new Date(selectedSession.applicationEndsAt!).toLocaleString()}</small>}
          </form>

          <form className="session-form exam-settings-form" onSubmit={(event) => void saveExamSchedule(event)}>
            <div className="exam-form-title"><Clock3 size={18} /><div><b>Exam schedule and location</b><small>Save separately from application times.</small></div></div>
            <label className="field"><span>Exam date and time</span><input type="datetime-local" required disabled={!scheduleEditable} value={examDateTime} onChange={(event) => setExamDateTime(event.target.value)} /></label>
            <div className="form-row">
              <label className="field"><span>Duration (minutes)</span><input type="number" min="1" max="600" required disabled={!scheduleEditable} value={examDurationMinutes} onChange={(event) => setExamDurationMinutes(event.target.value)} /></label>
              <label className="field"><span>Location</span><input maxLength={200} required disabled={!scheduleEditable} placeholder="Exam venue" value={examLocation} onChange={(event) => setExamLocation(event.target.value)} /></label>
            </div>
            <button className="button button-outline full-width" disabled={busy || !scheduleEditable}>{busy ? 'Saving…' : 'Save exam schedule'}<Save size={15} /></button>
            {scheduleSaved && <small className="setup-hint"><MapPin size={13} /> {selectedSession.examLocation} · {new Date(selectedSession.examDateTime!).toLocaleString()}</small>}
          </form>
        </div>
        <form className="exam-applicants" onSubmit={(event) => void saveScores(event)}>
          <div className="panel-heading exam-applicants-heading">
            <div><div className="section-label">Applicants</div><h2>Applicant details and scores</h2></div>
            <span className="count-pill">{selectedSession.applicantCount ?? applicants.length} applicants</span>
          </div>
          {selectedSession.status !== 'exam_completed' && <p className="empty-state">Applicant scores will be enabled after the administrator marks the exam completed in Admission overview.</p>}
          {loadingApplicants ? <p className="empty-state">Loading applicants…</p>
            : !applicants.length ? <p className="empty-state">No applicants have submitted applications for this session yet.</p>
              : <div className="table-scroll"><table><thead><tr><th>Exam number</th><th>Applicant</th><th>Email</th><th>Division / class</th><th>Score</th></tr></thead><tbody>
                {applicants.map((applicant) => <tr key={applicant._id}>
                  <td><b>{applicant.examNumber}</b></td>
                  <td>{applicant.applicant.firstName} {applicant.applicant.middleName} {applicant.applicant.lastName}</td>
                  <td>{applicant.applicantUserId.email}</td>
                  <td>{applicant.requestedDivision} · {applicant.requestedClass}</td>
                  <td><input className="score-input" type="number" min="0" max={selectedSession.maxScore} value={draftScores[applicant._id] ?? ''} disabled={!scoreEditable || loadingApplicants} onChange={(event) => setDraftScores({ ...draftScores, [applicant._id]: event.target.value })} aria-label={`Score for ${applicant.examNumber}`} /></td>
                </tr>)}
              </tbody></table></div>}
          {applicants.length > 0 && <div className="exam-score-footer">
            {selectedSession.admissionReleasedAt && <span>Admission released; scores are locked.</span>}
            {scoreEditable && <button className="button button-primary" disabled={busy || !changedScores.length}><Check size={16} />{busy ? 'Saving scores…' : `Save scores${changedScores.length ? ` (${changedScores.length})` : ''}`}</button>}
          </div>}
        </form>
      </>}
    </section>
  </div>;
}
