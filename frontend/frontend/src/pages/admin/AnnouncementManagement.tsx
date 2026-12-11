import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Megaphone, Pencil, Trash2 } from 'lucide-react';
import { api, type ApiResponse } from '../../services/api';
import type { AdminAnnouncement, AnnouncementRecipient, PushDispatchSummary } from '../../types';
import { getErrorMessage } from '../../utils/getErrorMessage';
import AnnouncementInbox from '../../components/common/AnnouncementInbox';

type DurationUnit = 'hours' | 'days';

export default function AnnouncementManagement() {
  const [recipients, setRecipients] = useState<AnnouncementRecipient[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [duration, setDuration] = useState('1');
  const [durationUnit, setDurationUnit] = useState<DurationUnit>('days');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [recipientResponse, announcementResponse] = await Promise.all([
        api.get<ApiResponse<{ recipients: AnnouncementRecipient[] }>>('/announcements/recipients'),
        api.get<ApiResponse<{ announcements: AdminAnnouncement[] }>>('/announcements/manage'),
      ]);
      setRecipients(recipientResponse.data.data.recipients);
      setAnnouncements(announcementResponse.data.data.announcements);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const resetForm = () => {
    setEditingId(null);
    setMessage('');
    setDuration('1');
    setDurationUnit('days');
    setSelectedIds([]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const durationValue = Number(duration);
    const durationHours = durationValue * (durationUnit === 'days' ? 24 : 1);
    if (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 8760) {
      setError('Choose a duration between 1 hour and 365 days.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one account to receive this announcement.');
      return;
    }

    setBusy(true);
    try {
      const payload = { message, durationHours, recipientIds: selectedIds };
      if (editingId) {
        const { data } = await api.patch<ApiResponse<{ announcement: AdminAnnouncement; push: PushDispatchSummary }>>(`/announcements/${editingId}`, payload);
        setNotice(pushReleaseMessage(data.data.push, 'updated'));
      } else {
        const { data } = await api.post<ApiResponse<{ announcement: AdminAnnouncement; push: PushDispatchSummary }>>('/announcements', payload);
        setNotice(pushReleaseMessage(data.data.push, 'released'));
      }
      resetForm();
      await load();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const edit = (announcement: AdminAnnouncement) => {
    setEditingId(announcement.id);
    setMessage(announcement.message);
    setSelectedIds(announcement.recipientIds.filter((id) => recipients.some((recipient) => recipient.id === id)));
    setDurationUnit(announcement.durationHours % 24 === 0 ? 'days' : 'hours');
    setDuration(String(announcement.durationHours % 24 === 0
      ? announcement.durationHours / 24
      : announcement.durationHours));
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (announcement: AdminAnnouncement) => {
    if (!window.confirm('Delete this announcement?')) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.delete(`/announcements/${announcement.id}`);
      if (editingId === announcement.id) resetForm();
      setNotice('Announcement deleted.');
      await load();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const toggleRecipient = (recipientId: string) => {
    setSelectedIds((current) => current.includes(recipientId)
      ? current.filter((id) => id !== recipientId)
      : [...current, recipientId]);
  };

  const pushReleaseMessage = (push: PushDispatchSummary, action: 'released' | 'updated') => {
    const prefix = action === 'released' ? 'Announcement released.' : 'Announcement updated.';
    if (push.error) return `${prefix} ${push.error}`;
    if (push.attempted === 0) return `${prefix} No recipients have enabled push notifications.`;
    if (push.failed > 0) return `${prefix} Push notifications sent to ${push.sent} of ${push.attempted} subscribed browsers.`;
    return `${prefix} Push notifications sent to ${push.sent} subscribed browsers.`;
  };

  return <div className="announcement-management">
    <AnnouncementInbox />
    <section className="data-panel">
      <div className="panel-heading">
        <div><div className="section-label">School updates</div><h2>{editingId ? 'Edit announcement' : 'Release an announcement'}</h2></div>
        <Megaphone size={20} aria-hidden="true" />
      </div>
      <form className="announcement-form" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span>Announcement</span>
          <textarea required maxLength={5000} rows={5} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write the announcement for your school community…" />
        </label>
        <div className="announcement-duration">
          <label className="field" htmlFor="announcement-duration"><span>Duration</span>
            <input id="announcement-duration" type="number" min="1" max={durationUnit === 'days' ? 365 : 8760} step="1" required value={duration} onChange={(event) => setDuration(event.target.value)} />
          </label>
          <label className="field" htmlFor="announcement-duration-unit"><span>Unit</span>
            <select id="announcement-duration-unit" value={durationUnit} onChange={(event) => setDurationUnit(event.target.value as DurationUnit)}>
              <option value="hours">Hours</option>
              <option value="days">Days</option>
            </select>
          </label>
        </div>
        <div className="announcement-submit-row">
          {editingId && <button type="button" className="button button-outline" disabled={busy} onClick={resetForm}>Cancel edit</button>}
          <button className="button button-primary" disabled={busy || loading || recipients.length === 0}>
            {busy ? 'Saving…' : editingId ? 'Save announcement' : 'Release announcement'}
          </button>
        </div>
        <p className="announcement-selection-hint">Choose the recipient accounts below before releasing the announcement.</p>
        {error && <div className="notice error" role="alert">{error}</div>}
        {notice && <div className="notice success" role="status">{notice}</div>}
        <section className="announcement-recipients" aria-labelledby="announcement-recipients-heading">
          <div className="announcement-recipient-heading">
            <div><h3 id="announcement-recipients-heading">Select recipient accounts</h3><p>Choose the active accounts that should receive this announcement.</p></div>
            {recipients.length > 0 && <button className="small-action" type="button" onClick={() => setSelectedIds(selectedIds.length === recipients.length ? [] : recipients.map(({ id }) => id))}>
              {selectedIds.length === recipients.length ? 'Clear selection' : 'Select all'}
            </button>}
          </div>
          {loading ? <p className="empty-state">Loading accounts…</p>
            : recipients.length === 0 ? <p className="empty-state">There are no other active accounts to receive announcements.</p>
              : <div className="announcement-recipient-list">{recipients.map((recipient) => (
                <label key={recipient.id} className="announcement-recipient">
                  <input type="checkbox" checked={selectedIds.includes(recipient.id)} onChange={() => toggleRecipient(recipient.id)} />
                  <span><b>{recipient.fullName}</b><small>{recipient.email}</small></span>
                  <em>{recipient.role}</em>
                </label>
              ))}</div>}
        </section>
      </form>
    </section>

    <section className="data-panel">
      <div className="panel-heading"><div><div className="section-label">Announcement history</div><h2>Your announcements</h2></div><span className="count-pill">{announcements.length}</span></div>
      {loading ? <p className="empty-state">Loading announcements…</p>
        : !announcements.length ? <p className="empty-state">You have not released any announcements.</p>
          : <div className="announcement-history">{announcements.map((announcement) => {
            const active = new Date(announcement.expiresAt).getTime() > Date.now();
            return <article className="announcement-history-card" key={announcement.id}>
              <div className="announcement-history-heading">
                <span className={`status ${active ? 'status-approved' : 'status-closed'}`}>{active ? 'Active' : 'Expired'}</span>
                <div className="row-actions">
                  {active && <button type="button" aria-label="Edit announcement" disabled={busy} onClick={() => edit(announcement)}><Pencil size={14} /> Edit</button>}
                  <button type="button" aria-label="Delete announcement" disabled={busy} onClick={() => void remove(announcement)}><Trash2 size={14} /> Delete</button>
                </div>
              </div>
              <p>{announcement.message}</p>
              <small>{announcement.recipientIds.length} recipient{announcement.recipientIds.length === 1 ? '' : 's'} · {active ? 'Expires' : 'Expired'} {new Date(announcement.expiresAt).toLocaleString()}</small>
            </article>;
          })}</div>}
    </section>
  </div>;
}
