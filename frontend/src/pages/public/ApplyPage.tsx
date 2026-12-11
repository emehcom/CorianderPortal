import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { AdmissionSession } from '../../types';
import Brand from '../../components/common/Brand';
import ThemeToggle from '../../components/common/ThemeToggle';
import { SCHOOL_CLASSES } from '../../constants/schoolClasses';

const schoolSlug = 'coriander-school';

interface ApplicationForm {
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  gender: 'female' | 'male' | '';
  requestedDivision: 'secondary';
  requestedClass: string;
  previousSchool: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const initialForm: ApplicationForm = {
  firstName: '',
  middleName: '',
  lastName: '',
  dateOfBirth: '',
  gender: '',
  requestedDivision: 'secondary',
  requestedClass: '',
  previousSchool: '',
  email: '',
  password: '',
  confirmPassword: '',
};

export default function ApplyPage() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [session, setSession] = useState<AdmissionSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<ApiResponse<{ session: AdmissionSession | null }>>(`/admission-sessions/open/${schoolSlug}`)
      .then(({ data }) => setSession(data.data.session))
      .catch((requestError: unknown) => setError(getErrorMessage(requestError)))
      .finally(() => setLoadingSession(false));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await api.post('/public/admissions', {
        schoolSlug,
        email: form.email,
        password: form.password,
        applicant: {
          firstName: form.firstName,
          middleName: form.middleName,
          lastName: form.lastName,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
        },
        requestedDivision: form.requestedDivision,
        requestedClass: form.requestedClass,
        previousSchool: form.previousSchool,
      });
      await refresh();
      navigate('/portal');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const update = <K extends keyof ApplicationForm>(key: K, value: ApplicationForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  return <main className="apply-page">
    <header className="apply-topbar">
      <Brand />
      <div className="apply-topbar-actions"><ThemeToggle /><Link className="back-link" to="/"><ArrowLeft size={15} /> Back to school website</Link></div>
    </header>
    <section className="apply-layout">
      <aside className="apply-intro">
        <div className="section-label">Coriander School · Admissions</div>
        <h1>Your next<br /><em>chapter starts here.</em></h1>
        <p>Apply directly. Your applicant account and exam number will be created when you submit.</p>
        {loadingSession ? <div className="exam-info">Loading admission session…</div> : session?.applicationsOpen
          ? <div className="exam-info"><span>Current entrance exam</span><strong>{session.year} admissions</strong><small>Apply by {new Date(session.applicationEndsAt!).toLocaleString()}</small><small>{new Date(session.examDateTime!).toLocaleString()} · {session.examDurationMinutes} minutes · {session.examLocation}</small></div>
          : session
            ? <div className="exam-info"><span>Application window</span><strong>{session.year} admissions</strong><small>{new Date(session.applicationStartsAt!).toLocaleString()} – {new Date(session.applicationEndsAt!).toLocaleString()}</small><small>Applications are accepted only during the scheduled window.</small></div>
          : <div className="exam-info"><span>Applications closed</span><strong>No active admission session</strong><small>Check back when the next session is announced.</small></div>}
      </aside>
      <section className="apply-form-panel">
        <div className="section-label">Online application</div>
        <h2>Start your admission application</h2>
        <p>Enter the student’s details below. Fields marked required must be completed before you submit.</p>
        {error && <div className="notice error" role="alert">{error}</div>}
        {!loadingSession && !session?.applicationsOpen ? !error && <div className="notice error">{session ? 'Applications are not open yet. Please apply during the scheduled application window.' : 'Applications are not open right now. You can’t submit an application until the school schedules a session.'}</div> : <form className="form" onSubmit={submit}>
          <div className="application-section">
            <div className="application-section-heading"><span>01</span><div><b>Student information</b><small>Tell us about the student applying for admission.</small></div></div>
            <div className="form-row">
            <label className="field"><span>First name <i>Required</i></span><input required autoComplete="given-name" maxLength={80} placeholder="Enter first name" value={form.firstName} onChange={(event) => update('firstName', event.target.value)} /></label>
            <label className="field"><span>Middle name <i>Optional</i></span><input autoComplete="additional-name" maxLength={80} placeholder="Enter middle name" value={form.middleName} onChange={(event) => update('middleName', event.target.value)} /></label>
            <label className="field"><span>Last name <i>Required</i></span><input required autoComplete="family-name" maxLength={80} placeholder="Enter last name" value={form.lastName} onChange={(event) => update('lastName', event.target.value)} /></label>
            </div>
            <div className="form-row">
            <label className="field"><span>Date of birth <i>Required</i></span><input type="date" required value={form.dateOfBirth} onChange={(event) => update('dateOfBirth', event.target.value)} /></label>
            <label className="field"><span>Gender <i>Required</i></span><select required value={form.gender} onChange={(event) => update('gender', event.target.value as ApplicationForm['gender'])}><option value="" disabled>Select gender</option><option value="female">Female</option><option value="male">Male</option></select></label>
            </div>
            <div className="form-row">
            <label className="field"><span>Class applying for <i>Required</i></span><select required value={form.requestedClass} onChange={(event) => update('requestedClass', event.target.value)}><option value="" disabled>Select a class</option>{SCHOOL_CLASSES.map((schoolClass) => <option value={schoolClass} key={schoolClass}>{schoolClass}</option>)}</select></label>
            <label className="field"><span>Previous school <i>Optional</i></span><input maxLength={160} placeholder="Name of previous school" value={form.previousSchool} onChange={(event) => update('previousSchool', event.target.value)} /></label>
            </div>
          </div>
          <div className="application-section">
            <div className="application-section-heading"><span>02</span><div><b>Account details</b><small>Create the login you will use to access your application dashboard.</small></div></div>
          <label className="field"><span>Email address <i>Required</i></span><input type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
          <div className="form-row">
            <label className="field"><span>Password <i>10+ characters</i></span><input type="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="Create a password" value={form.password} onChange={(event) => update('password', event.target.value)} /></label>
            <label className="field"><span>Confirm password <i>Required</i></span><input type="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="Enter password again" value={form.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} /></label>
          </div>
          </div>
          <div className="application-submit-note"><span> <strong>Before you submit</strong> </span><small>Check that the student’s details are correct. You’ll use the email and password above to sign in to your applicant dashboard.</small></div>
          <button className="button button-primary full-width" disabled={busy || loadingSession || !session}>{busy ? 'Submitting application…' : 'Submit admission application'}<ArrowRight size={17} /></button>
        </form>}
        <p className="form-foot">Already applied? <Link to="/login">Sign in to your applicant dashboard</Link></p>
      </section>
    </section>
  </main>;
}
