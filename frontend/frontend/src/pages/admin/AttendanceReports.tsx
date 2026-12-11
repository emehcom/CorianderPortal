import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Download, Filter } from 'lucide-react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';

interface AttendanceReport {
  filters: {
    startDate: string;
    endDate: string;
    division: string | null;
    className: string | null;
  };
  repeatAbsenceThreshold: number;
  summary: {
    totalRecords: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    repeatedAbsenceStudents: number;
  };
  repeatedAbsenceStudents: {
    studentId: string;
    admissionNumber: string;
    studentName: string;
    division: string;
    className: string;
    absenceCount: number;
  }[];
  classes: { division: string; className: string }[];
  records: {
    attendanceDate: string;
    academicYear: string;
    division: string;
    className: string;
    studentId: string | null;
    admissionNumber: string;
    studentName: string;
    status: 'present' | 'absent' | 'late' | 'excused';
    absenceCount: number;
    repeatedAbsence: boolean;
  }[];
}

function localDateOffset(daysAgo: number) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function csvCell(value: string | number) {
  const text = String(value);
  const safeText = /^[\t\r=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export default function AttendanceReports() {
  const [startDate, setStartDate] = useState(localDateOffset(29));
  const [endDate, setEndDate] = useState(localDateOffset(0));
  const [classSelection, setClassSelection] = useState('');
  const [report, setReport] = useState<AttendanceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadReport = async (event?: FormEvent) => {
    event?.preventDefault();
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ startDate, endDate, division: 'secondary' });
      if (classSelection) {
        const selectedClass = report?.classes.find((item) => JSON.stringify([item.division, item.className]) === classSelection);
        if (selectedClass) {
          query.set('className', selectedClass.className);
        }
      }
      const { data } = await api.get<ApiResponse<{ report: AttendanceReport }>>(`/admin/attendance?${query}`);
      setReport(data.data.report);
    } catch (requestError) {
      setReport(null);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadReport(); }, []);

  const downloadCsv = () => {
    if (!report?.records.length) return;
    const header = [
      'Date',
      'Academic year',
      'Division',
      'Class',
      'Admission number',
      'Student',
      'Status',
      'Absences in selected range',
      `Repeated absence (${report.repeatAbsenceThreshold}+)`,
    ];
    const rows = report.records.map((record) => [
      record.attendanceDate,
      record.academicYear,
      record.division,
      record.className,
      record.admissionNumber,
      record.studentName,
      record.status,
      record.absenceCount,
      record.repeatedAbsence ? 'Yes' : 'No',
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance-${report.filters.startDate}-${report.filters.endDate}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const availableClasses = report?.classes.filter((item) => item.division === 'secondary') ?? [];

  return <>
    <section className="data-panel attendance-report-panel">
      <div className="panel-heading">
        <div><div className="section-label">Attendance analytics</div><h2>Class and date report</h2></div>
        <button type="button" className="button button-outline" disabled={loading || !report?.records.length} onClick={downloadCsv}>
          <Download size={15} /> Export CSV
        </button>
      </div>
      <form className="attendance-report-filters" onSubmit={(event) => void loadReport(event)}>
        <label className="field"><span>From</span><input type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label className="field"><span>To</span><input type="date" required value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label className="field"><span>Class</span>
          <select value={classSelection} onChange={(event) => setClassSelection(event.target.value)}>
            <option value="">All classes</option>
            {availableClasses.map((item) => <option key={`${item.division}-${item.className}`} value={JSON.stringify([item.division, item.className])}>
              Secondary · {item.className}
            </option>)}
          </select>
        </label>
        <button className="button button-primary" disabled={loading}><Filter size={15} />{loading ? 'Loading…' : 'Apply filters'}</button>
      </form>
      {error && <div className="notice error attendance-notice" role="alert">{error}</div>}
      {!report && loading ? <p className="empty-state">Loading attendance report…</p>
        : report && <>
          <div className="attendance-report-metrics">
            <article><span>Attendance entries</span><b>{report.summary.totalRecords}</b></article>
            <article><span>Present</span><b>{report.summary.present}</b></article>
            <article><span>Absent</span><b>{report.summary.absent}</b></article>
            <article><span>Late / excused</span><b>{report.summary.late + report.summary.excused}</b></article>
            <article><span>Repeated absences ({report.repeatAbsenceThreshold}+)</span><b>{report.summary.repeatedAbsenceStudents}</b></article>
          </div>
          <section className="attendance-report-section">
            <div className="panel-heading"><div><div className="section-label">Follow-up list</div><h3>Repeated absences</h3></div></div>
            {!report.repeatedAbsenceStudents.length ? <p className="empty-state">No students reached the repeated-absence threshold in this date range.</p>
              : <div className="table-scroll"><table><thead><tr><th>Student</th><th>Admission number</th><th>Class</th><th>Absences</th></tr></thead><tbody>
                {report.repeatedAbsenceStudents.map((student) => <tr key={student.studentId}>
                  <td><b>{student.studentName}</b></td><td>{student.admissionNumber}</td>
                  <td>{student.division} · {student.className}</td><td>{student.absenceCount}</td>
                </tr>)}
              </tbody></table></div>}
          </section>
          <section className="attendance-report-section">
            <div className="panel-heading"><div><div className="section-label">Daily register entries</div><h3>Attendance records</h3></div></div>
            {!report.records.length ? <p className="empty-state">No attendance records match these filters.</p>
              : <div className="table-scroll"><table><thead><tr><th>Date</th><th>Student</th><th>Admission number</th><th>Class</th><th>Status</th><th>Absences in range</th></tr></thead><tbody>
                {report.records.map((record, index) => <tr key={`${record.studentId}-${record.attendanceDate}-${index}`}>
                  <td>{record.attendanceDate}</td><td><b>{record.studentName}</b></td><td>{record.admissionNumber}</td>
                  <td>{record.division} · {record.className}</td><td><span className={`status status-${record.status}`}>{record.status}</span></td>
                  <td>{record.absenceCount}{record.repeatedAbsence ? ' · Follow-up' : ''}</td>
                </tr>)}
              </tbody></table></div>}
          </section>
        </>}
    </section>
  </>;
}
