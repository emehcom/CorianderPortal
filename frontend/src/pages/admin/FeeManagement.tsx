import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, type ApiResponse } from '../../services/api';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { AcademicTerm, AdminFeeSchedule } from '../../types';
import { SCHOOL_CLASSES } from '../../constants/schoolClasses';

const currentYear = new Date().getFullYear();

function formatMoney(amountKobo: number) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export default function FeeManagement() {
  const [schedules, setSchedules] = useState<AdminFeeSchedule[]>([]);
  const [form, setForm] = useState({
    academicYear: `${currentYear}/${currentYear + 1}`,
    term: 'term1' as AcademicTerm,
    name: '',
    description: '',
    division: 'secondary' as const,
    className: '',
    amount: '',
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSchedules = async () => {
    setError('');
    try {
      const { data } = await api.get<ApiResponse<{ schedules: AdminFeeSchedule[] }>>('/fee-schedules');
      setSchedules(data.data.schedules);
      return true;
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadSchedules(); }, []);

  const createSchedule = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!/^\d+(\.\d{1,2})?$/.test(form.amount)) {
      setError('Enter a valid fee amount with up to two decimal places.');
      return;
    }
    const amountKobo = Math.round(Number(form.amount) * 100);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
      setError('Fee amount must be greater than zero.');
      return;
    }

    setBusy(true);
    try {
      await api.post('/fee-schedules', {
        academicYear: form.academicYear,
        term: form.term,
        name: form.name,
        description: form.description,
        division: 'secondary',
        className: form.className,
        amountKobo,
      });
      setForm({ ...form, name: '', description: '', className: '', amount: '' });
      if (await loadSchedules()) setNotice('School fee schedule published.');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return <section className="data-panel fee-management">
    <div className="panel-heading"><div><div className="section-label">School fees</div><h2>Fee schedules</h2></div></div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {notice && <div className="notice success" role="status">{notice}</div>}
    <form className="academic-course-form" onSubmit={(event) => void createSchedule(event)}>
      <label className="field"><span>Academic year</span><input required pattern="\d{4}/\d{4}" value={form.academicYear} onChange={(event) => setForm({ ...form, academicYear: event.target.value })} /></label>
      <label className="field"><span>Term</span><select value={form.term} onChange={(event) => setForm({ ...form, term: event.target.value as AcademicTerm })}><option value="term1">Term 1</option><option value="term2">Term 2</option><option value="term3">Term 3</option></select></label>
      <label className="field"><span>School level</span><input value="Secondary School" readOnly aria-readonly="true" /></label>
      <label className="field"><span>Class</span><select required value={form.className} onChange={(event) => setForm({ ...form, className: event.target.value })}><option value="" disabled>Select a class</option>{SCHOOL_CLASSES.map((schoolClass) => <option value={schoolClass} key={schoolClass}>{schoolClass}</option>)}</select></label>
      <label className="field"><span>Fee name</span><input required maxLength={100} placeholder="e.g. Tuition" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <label className="field"><span>Amount (NGN)</span><input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
      <label className="field fee-description"><span>Description (optional)</span><input maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Publish fee schedule'}</button>
    </form>

    {loading ? <p className="empty-state">Loading fee schedules…</p>
      : !schedules.length ? <p className="empty-state">No school fee schedules have been published.</p>
        : <div className="fee-schedule-list">{schedules.map((schedule) => <article className="fee-schedule-row" key={schedule._id}>
          <div><b>{schedule.name}</b><span>{schedule.academicYear} · {schedule.term.replace('term', 'Term ')} · Secondary School · {schedule.className}</span></div>
          <strong>{formatMoney(schedule.amountKobo)}</strong>
        </article>)}</div>}
  </section>;
}
