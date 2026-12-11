import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { AdminCourseOffering, AcademicTerm } from '../../types';
import { SCHOOL_CLASSES } from '../../constants/schoolClasses';

const currentYear = new Date().getFullYear();

export default function AcademicManagement() {
  const [courses, setCourses] = useState<AdminCourseOffering[]>([]);
  const [form, setForm] = useState({
    academicYear: `${currentYear}/${currentYear + 1}`,
    term: 'term1' as AcademicTerm,
    code: '',
    name: '',
    division: 'secondary' as const,
    className: '',
  });
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCourses = async () => {
    setError('');
    try {
      const { data } = await api.get<ApiResponse<{ courses: AdminCourseOffering[] }>>('/courses');
      setCourses(data.data.courses);
      setScoreDrafts(Object.fromEntries(data.data.courses.flatMap((course) => course.registrations.map((registration) => [
        registration.id,
        registration.score === undefined ? '' : String(registration.score),
      ]))));
      return true;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadCourses(); }, []);

  const createCourse = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.post('/courses', form);
      setForm({ ...form, code: '', name: '', className: '' });
      if (await loadCourses()) setNotice('Course published for student registration.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const toggleRegistration = async (course: AdminCourseOffering) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/courses/${course.id}`, { registrationOpen: !course.registrationOpen });
      if (await loadCourses()) setNotice(course.registrationOpen ? 'Course registration closed.' : 'Course registration opened.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const saveScore = async (courseId: string, registrationId: string) => {
    const rawScore = scoreDrafts[registrationId];
    const score = Number(rawScore);
    if (!rawScore?.trim() || !Number.isFinite(score) || score < 0 || score > 100) {
      setError('Enter a course score between 0 and 100.');
      return;
    }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.patch(`/courses/${courseId}/registrations/${registrationId}`, { score });
      if (await loadCourses()) setNotice('Course score saved.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return <section className="data-panel academic-management">
    <div className="panel-heading"><div><div className="section-label">Academics</div><h2>Course registration and results</h2></div></div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {notice && <div className="notice success" role="status">{notice}</div>}
    <form className="academic-course-form" onSubmit={(event) => void createCourse(event)}>
      <label className="field"><span>Academic year</span><input required pattern="\d{4}/\d{4}" value={form.academicYear} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} /></label>
      <label className="field"><span>Term</span><select value={form.term} onChange={(event) => setForm({ ...form, term: event.target.value as AcademicTerm })}><option value="term1">Term 1</option><option value="term2">Term 2</option><option value="term3">Term 3</option></select></label>
      <label className="field"><span>School level</span><input value="Secondary School" readOnly aria-readonly="true" /></label>
      <label className="field"><span>Class</span><select required value={form.className} onChange={(event) => setForm({ ...form, className: event.target.value })}><option value="" disabled>Select a class</option>{SCHOOL_CLASSES.map((schoolClass) => <option value={schoolClass} key={schoolClass}>{schoolClass}</option>)}</select></label>
      <label className="field"><span>Course code</span><input required maxLength={20} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></label>
      <label className="field"><span>Course name</span><input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Publish course'}</button>
    </form>

    {loading ? <p className="empty-state">Loading course offerings…</p>
      : !courses.length ? <p className="empty-state">No courses have been published yet.</p>
        : <div className="academic-course-list">{courses.map((course) => <article className="academic-course" key={course.id}>
          <div className="academic-course-heading">
            <div><b>{course.code} · {course.name}</b><span>{course.academicYear} · {course.term.replace('term', 'Term ')} · Secondary School · {course.className}</span></div>
            <button type="button" className="button button-outline" disabled={busy || Boolean(course.examCompletedAt)} onClick={() => void toggleRegistration(course)}>
              {course.resultsReleasedAt ? 'Results released' : course.examCompletedAt ? 'Exam completed' : course.registrationOpen ? 'Close registration' : 'Open registration'}
            </button>
          </div>
          {!course.registrations.length ? <p className="empty-state">No students registered for this course yet.</p>
            : <div className="table-scroll"><table><thead><tr><th>Student</th><th>Registration number</th><th>Score / 100</th><th></th></tr></thead><tbody>
              {course.registrations.map((registration) => <tr key={registration.id}>
                <td>{registration.student.fullName}</td>
                <td>{registration.student.registrationNumber}</td>
                <td>{course.resultsReleasedAt ? registration.score ?? '—' : <input className="score-input" type="number" min="0" max="100" aria-label={`Score for ${registration.student.registrationNumber}`} value={scoreDrafts[registration.id] ?? ''} onChange={(event) => setScoreDrafts({ ...scoreDrafts, [registration.id]: event.target.value })} />}</td>
                <td>{!course.resultsReleasedAt && <button type="button" className="small-action" disabled={busy || (scoreDrafts[registration.id] ?? '') === (registration.score === undefined ? '' : String(registration.score))} onClick={() => void saveScore(course.id, registration.id)}>Save score</button>}</td>
              </tr>)}
            </tbody></table></div>}
        </article>)}</div>}
  </section>;
}
