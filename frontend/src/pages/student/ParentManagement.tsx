import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, type ApiResponse } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../utils/getErrorMessage';
import type { StudentParentRelationship } from '../../types';

export default function ParentManagement({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [relationships, setRelationships] = useState<StudentParentRelationship[]>([]);
  const [createForm, setCreateForm] = useState({
    registrationNumber: user?.registrationNumber ?? '',
    parentName: '',
    parentEmail: '',
    password: '',
    confirmPassword: '',
  });
  const [parentEmail, setParentEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadRelationships = async () => {
    setError('');
    try {
      const { data } = await api.get<ApiResponse<{ relationships: StudentParentRelationship[] }>>('/student/parents');
      setRelationships(data.data.relationships);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadRelationships(); }, []);

  const createAccount = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.post('/student/parents', createForm);
      setCreateForm({ ...createForm, parentName: '', parentEmail: '', password: '', confirmPassword: '' });
      setNotice('Parent account created and linked to your student account.');
      await loadRelationships();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const requestLink = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.post('/student/parent-requests', { parentEmail });
      setParentEmail('');
      setNotice('Request sent. The parent must accept it before your account is linked.');
      await loadRelationships();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return <section className="data-panel parent-management">
    <div className="panel-heading">
      <div><div className="section-label">Parent access</div><h2>Manage parent accounts</h2></div>
      <button className="small-action" type="button" onClick={onClose}>Close</button>
    </div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {notice && <div className="notice success" role="status">{notice}</div>}
    <div className="parent-management-grid">
      <form className="form parent-management-form" onSubmit={(event) => void createAccount(event)}>
        <h3>Create a parent account</h3>
        <p>Use your registration number to create a parent account linked to you.</p>
        <label className="field"><span>Your registration number</span><input required value={createForm.registrationNumber} onChange={(event) => setCreateForm({ ...createForm, registrationNumber: event.target.value })} /></label>
        <label className="field"><span>Parent full name</span><input required minLength={2} maxLength={120} value={createForm.parentName} onChange={(event) => setCreateForm({ ...createForm, parentName: event.target.value })} /></label>
        <label className="field"><span>Parent email</span><input required type="email" autoComplete="email" value={createForm.parentEmail} onChange={(event) => setCreateForm({ ...createForm, parentEmail: event.target.value })} /></label>
        <label className="field"><span>Set parent password</span><input required type="password" autoComplete="new-password" minLength={10} value={createForm.password} onChange={(event) => setCreateForm({ ...createForm, password: event.target.value })} /></label>
        <label className="field"><span>Confirm password</span><input required type="password" autoComplete="new-password" minLength={10} value={createForm.confirmPassword} onChange={(event) => setCreateForm({ ...createForm, confirmPassword: event.target.value })} /></label>
        <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Create parent account'}</button>
      </form>

      <form className="form parent-management-form" onSubmit={(event) => void requestLink(event)}>
        <h3>Request an existing parent</h3>
        <p>The parent will receive a request and must accept before viewing your information.</p>
        <label className="field"><span>Parent account email</span><input required type="email" autoComplete="email" value={parentEmail} onChange={(event) => setParentEmail(event.target.value)} /></label>
        <button className="button button-outline" disabled={busy || !parentEmail.trim()}>{busy ? 'Sending…' : 'Send parent request'}</button>
      </form>
    </div>

    <div className="parent-link-list">
      <h3>Your parent links</h3>
      {loading ? <p className="empty-state">Loading parent links…</p>
        : !relationships.length ? <p className="empty-state">No parent accounts are linked yet.</p>
          : relationships.map((relationship) => <div className="parent-link-row" key={relationship.id}>
            <div><b>{relationship.parentName}</b><span>{relationship.parentEmail}</span></div>
            <span className={`status status-${relationship.status}`}>{relationship.status}</span>
          </div>)}
    </div>
  </section>;
}
