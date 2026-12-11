import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { AdminCourseOffering } from '../../types';

type StaffPosition = 'teacher' | 'principal';

interface StaffAccount {
  id: string;
  fullName: string;
  email: string;
  position: StaffPosition;
  assignedCourses: {
    id: string;
    academicYear: string;
    term: string;
    code: string;
    name: string;
    className: string;
  }[];
}

interface CreatedStaffAccount {
  fullName: string;
  email: string;
  position: StaffPosition;
  loginCode: string;
}

export default function StaffManagement() {
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [courses, setCourses] = useState<AdminCourseOffering[]>([]);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    position: 'teacher' as StaffPosition,
    courseOfferingIds: [] as string[],
  });
  const [createdStaff, setCreatedStaff] = useState<CreatedStaffAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [resettingStaffId, setResettingStaffId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setError('');
    try {
      const [staffResponse, courseResponse] = await Promise.all([
        api.get<ApiResponse<{ staff: StaffAccount[] }>>('/staff'),
        api.get<ApiResponse<{ courses: AdminCourseOffering[] }>>('/courses'),
      ]);
      setStaff(staffResponse.data.data.staff);
      setCourses(courseResponse.data.data.courses);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const toggleCourse = (courseId: string) => {
    setForm((current) => ({
      ...current,
      courseOfferingIds: current.courseOfferingIds.includes(courseId)
        ? current.courseOfferingIds.filter((id) => id !== courseId)
        : [...current.courseOfferingIds, courseId],
    }));
  };

  const createStaff = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setCreatedStaff(null);
    if (!form.courseOfferingIds.length) {
      setError('Assign at least one course to this staff account.');
      return;
    }

    setBusy(true);
    try {
      const { data } = await api.post<ApiResponse<{ staff: CreatedStaffAccount }>>('/staff', form);
      setCreatedStaff(data.data.staff);
      setNotice('Staff account created.');
      setForm({ fullName: '', email: '', position: 'teacher', courseOfferingIds: [] });
      await load();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const resetStaffCredentials = async (member: StaffAccount) => {
    if (!window.confirm(`Reset ${member.fullName}'s password to their staff login code?`)) return;
    setError('');
    setNotice('');
    setCreatedStaff(null);
    setResettingStaffId(member.id);
    try {
      const { data } = await api.post<ApiResponse<{
        staff: CreatedStaffAccount;
      }>>(`/staff/${member.id}/reset-login`);
      setCreatedStaff(data.data.staff);
      setNotice('Staff login credentials reissued.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setResettingStaffId(null);
    }
  };

  return <section className="data-panel staff-management">
    <div className="panel-heading"><div><div className="section-label">Staff accounts</div><h2>Create a staff account</h2></div></div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {notice && <div className="notice success" role="status">{notice}</div>}
    {createdStaff && <div className="staff-credential">
      <b>Share these sign-in details with {createdStaff.fullName}.</b>
      <span>Login ID and initial password: <strong>{createdStaff.loginCode}</strong></span>
      <small>Use the staff code in the login email/registration field. The staff member can change this password after signing in.</small>
    </div>}

    <form className="staff-create-form" onSubmit={(event) => void createStaff(event)}>
      <label className="field"><span>Staff full name</span><input required minLength={2} maxLength={120} value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></label>
      <label className="field"><span>Staff email</span><input required type="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
      <label className="field"><span>Position</span><select value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value as StaffPosition })}><option value="teacher">Teacher</option><option value="principal">Principal</option></select></label>
      <fieldset className="staff-course-picker">
        <legend>Assign courses</legend>
        {!courses.length ? <p className="empty-state">Publish courses in the Course menu before assigning staff.</p>
          : <div>{courses.map((course) => <label key={course.id}>
            <input type="checkbox" checked={form.courseOfferingIds.includes(course.id)} onChange={() => toggleCourse(course.id)} />
            <span>{course.code} · {course.name} — {course.academicYear}, {course.term.replace('term', 'Term ')} · {course.className}</span>
          </label>)}</div>}
      </fieldset>
      <button className="button button-primary" disabled={busy || !courses.length}>{busy ? 'Creating…' : 'Create staff account'}</button>
    </form>

    <div className="staff-list">
      <div className="panel-heading"><div><div className="section-label">School staff</div><h2>Staff accounts</h2></div></div>
      {loading ? <p className="empty-state">Loading staff accounts…</p>
        : !staff.length ? <p className="empty-state">No staff accounts have been created.</p>
          : staff.map((member) => <article className="staff-list-row" key={member.id}>
            <div><b>{member.fullName}</b><span>{member.email} · {member.position}</span>
              <small>{member.assignedCourses.map((course) => `${course.code} · ${course.name} (${course.className})`).join(' / ')}</small>
            </div>
            <button className="button button-secondary" disabled={resettingStaffId !== null} onClick={() => void resetStaffCredentials(member)}>
              {resettingStaffId === member.id ? 'Resetting…' : 'Reissue login credentials'}
            </button>
          </article>)}
    </div>
  </section>;
}
