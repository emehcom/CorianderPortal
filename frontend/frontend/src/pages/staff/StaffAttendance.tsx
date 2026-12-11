import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { CheckCheck } from 'lucide-react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceClassOption {
  id: string;
  academicYear: string;
  term: string;
  code: string;
  name: string;
  division: string;
  className: string;
}

interface AttendanceStudent {
  studentId: string;
  admissionNumber: string;
  fullName: string;
  status: AttendanceStatus | null;
}

interface AttendanceRegister {
  courseId: string;
  academicYear: string;
  term: string;
  division: string;
  className: string;
  attendanceDate: string;
  students: AttendanceStudent[];
}

interface AttendanceSaveResult {
  savedCount: number;
  newlyAbsentCount: number;
  notifications: {
    configured: boolean;
    attempted: number;
    sent: number;
    failed: number;
    error?: string;
  };
}

function localDateValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getUniqueClasses(courses: AttendanceClassOption[]) {
  const byClass = new Map<string, AttendanceClassOption>();
  courses.forEach((course) => {
    if (!course.className.trim()) return;
    const key = `${course.academicYear}|${course.division}|${course.className}`;
    if (!byClass.has(key)) byClass.set(key, course);
  });
  return [...byClass.values()];
}

export default function StaffAttendance({ courses }: { courses: AttendanceClassOption[] }) {
  const classes = getUniqueClasses(courses);
  const [courseId, setCourseId] = useState(classes[0]?.id ?? '');
  const [date, setDate] = useState(localDateValue);
  const [register, setRegister] = useState<AttendanceRegister | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadRegister = async () => {
    if (!courseId || !date) return;
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ courseId, date });
      const { data } = await api.get<ApiResponse<{ register: AttendanceRegister }>>(`/staff/attendance?${query}`);
      setRegister(data.data.register);
    } catch (requestError) {
      setRegister(null);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadRegister(); }, [courseId, date]);

  const changeStatus = (studentId: string, event: ChangeEvent<HTMLSelectElement>) => {
    const status = event.target.value as AttendanceStatus | '';
    setRegister((current) => current && ({
      ...current,
      students: current.students.map((student) => student.studentId === studentId
        ? { ...student, status: status || null }
        : student),
    }));
  };

  const markAllPresent = () => {
    setRegister((current) => current && ({
      ...current,
      students: current.students.map((student) => ({ ...student, status: 'present' })),
    }));
  };

  const save = async () => {
    if (!register) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const { data } = await api.put<ApiResponse<AttendanceSaveResult>>('/staff/attendance', {
        courseId,
        date,
        records: register.students.map(({ studentId, status }) => ({ studentId, status })),
      });
      const { savedCount, newlyAbsentCount, notifications } = data.data;
      let saveNotice = `Attendance saved for ${savedCount} students.`;
      if (newlyAbsentCount > 0) {
        if (notifications.error) saveNotice += ` ${notifications.error}`;
        else if (!notifications.configured) saveNotice += ' Parent alerts were not sent because push notifications are not configured.';
        else if (!notifications.attempted) saveNotice += ' No linked parent browser subscriptions were found for the new absences.';
        else saveNotice += ` Parent push alerts sent to ${notifications.sent} of ${notifications.attempted} subscribed browsers.${notifications.failed ? ` ${notifications.failed} failed.` : ''}`;
      }
      setNotice(saveNotice);
      await loadRegister();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const allStudentsMarked = Boolean(register?.students.length)
    && register?.students.every((student) => student.status !== null);
  const markedCount = register?.students.filter((student) => student.status !== null).length ?? 0;

  return <section className="data-panel attendance-panel">
    <div className="panel-heading">
      <div><div className="section-label">Class register</div><h2>Daily attendance</h2></div>
      <CheckCheck size={19} aria-hidden="true" />
    </div>
    <div className="attendance-controls">
      <label className="field"><span>Assigned class</span>
        <select value={courseId} disabled={!classes.length} onChange={(event) => { setNotice(''); setCourseId(event.target.value); }} required>
          {classes.map((course) => <option value={course.id} key={`${course.academicYear}-${course.division}-${course.className}`}>
            {course.academicYear} · {course.division} · {course.className} · {course.code}
          </option>)}
        </select>
      </label>
      <label className="field"><span>Attendance date</span>
        <input type="date" value={date} onChange={(event) => { setNotice(''); setDate(event.target.value); }} required />
      </label>
    </div>
    {error && <div className="notice error attendance-notice" role="alert">{error}</div>}
    {notice && <div className="notice success attendance-notice" role="status">{notice}</div>}
    {!classes.length ? <p className="empty-state">No assigned course has a class available for attendance.</p>
      : loading ? <p className="empty-state">Loading the class register…</p>
        : register && !register.students.length ? <p className="empty-state">There are no active students in this class.</p>
          : register && <>
            <div className="attendance-register-heading">
              <div><b>{register.className} · {register.division}</b><span>{register.academicYear} · {register.attendanceDate}</span></div>
              <div className="attendance-register-actions">
                <span className="count-pill">{markedCount} / {register.students.length} marked</span>
                <button type="button" className="small-action" onClick={markAllPresent}>Mark all present</button>
              </div>
            </div>
            <div className="table-scroll">
              <table className="attendance-table">
                <thead><tr><th>Student</th><th>Admission number</th><th>Attendance</th></tr></thead>
                <tbody>{register.students.map((student) => <tr key={student.studentId}>
                  <td><b>{student.fullName}</b></td>
                  <td>{student.admissionNumber}</td>
                  <td><select aria-label={`Attendance status for ${student.fullName}`} value={student.status ?? ''} onChange={(event) => changeStatus(student.studentId, event)}>
                    <option value="">Select status</option>
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="late">Late</option>
                    <option value="excused">Excused</option>
                  </select></td>
                </tr>)}</tbody>
              </table>
            </div>
            <div className="attendance-save-row">
              <button type="button" className="button button-primary" disabled={saving || loading || !allStudentsMarked} onClick={() => void save()}>
                {saving ? 'Saving attendance…' : 'Save attendance'}
              </button>
            </div>
          </>}
  </section>;
}
