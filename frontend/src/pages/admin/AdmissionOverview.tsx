import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Check, LockKeyhole, Megaphone, Plus, StopCircle } from 'lucide-react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { AdmissionSession } from '../../types';

interface Props {
  sessions: AdmissionSession[];
  onReload: () => Promise<boolean>;
  onSessionCreated: (sessionId: string) => void;
}

export default function AdmissionOverview({ sessions, onReload, onSessionCreated }: Props) {
  const [selectedId, setSelectedId] = useState('');
  const [cutOffMark, setCutOffMark] = useState('');
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [newSessionYear, setNewSessionYear] = useState(String(new Date().getFullYear()));
  const [createError, setCreateError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const selectedSession = useMemo(
    () => sessions.find((session) => session._id === selectedId),
    [sessions, selectedId],
  );
  const hasOpenApplications = selectedSession?.status === 'application_open' && !selectedSession.applicationsClosedAt;
  const applicationWindowCurrentlyOpen = Boolean(hasOpenApplications
    && selectedSession?.applicationStartsAt
    && selectedSession.applicationEndsAt
    && new Date(selectedSession.applicationStartsAt) <= new Date()
    && new Date(selectedSession.applicationEndsAt) > new Date());
  const isReleased = Boolean(selectedSession?.admissionReleasedAt);
  const canEditCutOff = selectedSession?.status === 'exam_completed' && !isReleased;
  const cutOffChanged = selectedSession
    ? cutOffMark !== String(selectedSession.cutOffMark)
    : false;
  const cutOffNeedsSave = Boolean(selectedSession && (!selectedSession.cutOffMarkConfigured || cutOffChanged));

  useEffect(() => {
    if (!selectedId) {
      const session = sessions.find((item) => item.status === 'application_open')
        || sessions.find((item) => item.status === 'exam_completed')
        || sessions[0];
      if (session) setSelectedId(session._id);
      return;
    }
    if (!sessions.some((session) => session._id === selectedId)) setSelectedId('');
  }, [selectedId, sessions]);

  useEffect(() => {
    setCutOffMark(selectedSession ? String(selectedSession.cutOffMark) : '');
  }, [selectedId, selectedSession?.cutOffMark]);

  useEffect(() => {
    setError('');
    setNotice('');
  }, [selectedId]);

  const performAction = async (payload: Record<string, unknown>, confirmation: string, success: string) => {
    if (!selectedSession || !window.confirm(confirmation)) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/admission-sessions/${selectedId}`, payload);
      await onReload();
      setNotice(success);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const saveCutOff = async () => {
    if (!selectedSession || !canEditCutOff) return;
    const value = Number(cutOffMark);
    if (!cutOffMark.trim() || !Number.isFinite(value) || value < 0 || value > selectedSession.maxScore) {
      setError(`Enter a cut-off mark between 0 and ${selectedSession.maxScore}.`);
      return;
    }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/admission-sessions/${selectedId}`, { cutOffMark: value });
      await onReload();
      setNotice('Cut-off mark saved. You can now release admission after all applicants have scores.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const createSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError('');
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data } = await api.post<ApiResponse<{ session: AdmissionSession }>>('/admission-sessions', {
        year: newSessionYear,
      });
      if (!await onReload()) {
        setCreateError(`Session ${newSessionYear} was created, but the list could not be refreshed. Reload the page to continue.`);
        return;
      }
      onSessionCreated(data.data.session._id);
    } catch (requestError) {
      setCreateError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const releaseAdmission = async () => {
    if (!selectedSession || !selectedSession.cutOffMarkConfigured || selectedSession.status !== 'exam_completed') return;
    const confirmation = `Release admission decisions for ${selectedSession.year}? Applicants scoring below ${selectedSession.cutOffMark} will see "No admission". Scores will be locked.`;
    await performAction(
      { releaseAdmission: true },
      confirmation,
      `Admission decisions for ${selectedSession.year} have been released.`,
    );
  };

  return <section className="data-panel admission-overview">
    <div className="panel-heading"><div><div className="section-label">Admission overview</div><h2>Control application and release decisions</h2></div>
      {selectedSession && <span className={`status status-${selectedSession.admissionReleasedAt ? 'closed' : selectedSession.status}`}>{selectedSession.admissionReleasedAt ? 'admission released' : selectedSession.status.replace('_', ' ')}</span>}
      <button type="button" className="button button-outline" disabled={busy} onClick={() => setShowCreateSession(!showCreateSession)}><Plus size={15} />Create session</button>
    </div>
    {showCreateSession && <form className="exam-create-session" onSubmit={(event) => void createSession(event)}>
      <label className="field"><span>New session year</span><input required pattern="\d{4}" maxLength={4} value={newSessionYear} onChange={(event) => setNewSessionYear(event.target.value)} /></label>
      <button className="button button-primary" disabled={busy}>{busy ? 'Creating…' : 'Create session'}</button>
      {createError && <div className="notice error" role="alert">{createError}</div>}
    </form>}
    {!sessions.length ? <p className="empty-state">Create an exam session before managing admission.</p>
      : <div className="admission-overview-body">
        <label className="field admission-session-picker"><span>Admission session</span><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{sessions.map((session) => <option value={session._id} key={session._id}>{session.year} · {session.status.replace('_', ' ')}</option>)}</select></label>
        {selectedSession && <>
          <div className="admission-progress-strip">
            <span><b>{selectedSession.applicantCount ?? 0}</b> applicants</span>
            <span><b>{selectedSession.scoredApplicantCount ?? 0}</b> scores saved</span>
            {selectedSession.applicationStartsAt && <span>Applications: {new Date(selectedSession.applicationStartsAt).toLocaleString()} – {new Date(selectedSession.applicationEndsAt!).toLocaleString()}</span>}
          </div>
          {error && <div className="notice error" role="alert">{error}</div>}
          {notice && <div className="notice success" role="status">{notice}</div>}
          <div className="admission-control-grid">
            <article className="admission-control-card">
              <div className="admission-control-icon"><StopCircle size={19} /></div>
              <div><h3>End application time</h3><p>Stop accepting applications immediately, even if the scheduled closing time has not arrived.</p></div>
              {selectedSession.applicationsClosedAt
                ? <span className="admission-control-status">Applications ended {new Date(selectedSession.applicationsClosedAt).toLocaleString()}</span>
                : applicationWindowCurrentlyOpen
                  ? <button className="button button-outline" disabled={busy} onClick={() => void performAction({ endApplications: true }, 'End the application window now? Applicants will no longer be able to submit applications.', 'Applications have been ended.')}>End application time</button>
                  : <span className="admission-control-status">{hasOpenApplications ? 'Application window is not currently open' : 'Application window not active'}</span>}
            </article>
            <article className="admission-control-card">
              <div className="admission-control-icon"><Check size={19} /></div>
              <div><h3>Exam completed</h3><p>Close the exam process and enable score entry on the Exam page.</p></div>
              {selectedSession.status === 'application_open'
                ? <button className="button button-outline" disabled={busy} onClick={() => void performAction({ status: 'exam_completed' }, 'Mark the exam completed? Applications and exam activity will stop, and score entry will be enabled.', 'Exam marked completed. Scores can now be entered on the Exam page.')}>Exam completed</button>
                : <span className="admission-control-status">{selectedSession.status === 'draft' ? 'Set an exam session first' : 'Exam completed'}</span>}
            </article>
            <article className="admission-control-card cutoff-control">
              <div className="admission-control-icon"><LockKeyhole size={19} /></div>
              <div><h3>Cut-off mark</h3><p>Save the minimum score applicants must meet to qualify for admission.</p></div>
              <form className="cutoff-save-form" onSubmit={(event) => { event.preventDefault(); void saveCutOff(); }}>
                <label className="field"><span>Cut-off mark (max {selectedSession.maxScore})</span><input type="number" min="0" max={selectedSession.maxScore} required disabled={!canEditCutOff || busy} value={cutOffMark} onChange={(event) => setCutOffMark(event.target.value)} /></label>
                <button type="button" className="button button-outline" disabled={!canEditCutOff || busy || !cutOffNeedsSave} onClick={() => void saveCutOff()}><Check size={15} />{busy ? 'Saving…' : 'Save cut-off mark'}</button>
              </form>
              {selectedSession.cutOffMarkConfigured && <span className="admission-control-status">Saved cut-off: {selectedSession.cutOffMark} / {selectedSession.maxScore}</span>}
              {!canEditCutOff && !isReleased && <small className="setup-hint">Mark the exam completed before setting the cut-off.</small>}
            </article>
            <article className="admission-control-card release-control">
              <div className="admission-control-icon"><Megaphone size={19} /></div>
              <div><h3>Release admission</h3><p>Applicants at or above the cut-off will be qualified; applicants below it will see “No admission”. Scores will then be locked.</p></div>
              {isReleased
                ? <span className="admission-control-status">Released {new Date(selectedSession.admissionReleasedAt!).toLocaleString()}</span>
                : <button className="button button-primary" disabled={busy || !selectedSession.cutOffMarkConfigured || selectedSession.status !== 'exam_completed'} onClick={() => void releaseAdmission()}>Release admission<Megaphone size={15} /></button>}
              {!isReleased && !selectedSession.cutOffMarkConfigured && <small className="setup-hint">Save the cut-off mark to enable release.</small>}
              {!isReleased && selectedSession.cutOffMarkConfigured && selectedSession.status === 'exam_completed' && (selectedSession.scoredApplicantCount ?? 0) < (selectedSession.applicantCount ?? 0) && <small className="setup-hint">Enter scores for all applicants before releasing.</small>}
            </article>
          </div>
        </>}
      </div>}
  </section>;
}
