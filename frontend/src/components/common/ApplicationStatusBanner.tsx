import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type ApiResponse } from '../../services/api';
import type { AdmissionSession } from '../../types';
import { getErrorMessage } from '../../utils/getErrorMessage';
import './ApplicationStatusBanner.css';

const schoolSlug = 'coriander-school';

export default function ApplicationStatusBanner() {
  const [session, setSession] = useState<AdmissionSession | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let boundaryTimeout: number | undefined;

    const checkApplicationWindow = async () => {
      try {
        const { data } = await api.get<ApiResponse<{ session: AdmissionSession | null }>>(
          `/admission-sessions/open/${schoolSlug}`,
        );
        if (!active) return;

        const currentSession = data.data.session;
        const isOpen = Boolean(currentSession?.applicationsOpen);
        setSession(isOpen ? currentSession : null);
        setError('');

        if (boundaryTimeout !== undefined) window.clearTimeout(boundaryTimeout);
        const nextBoundary = isOpen
          ? currentSession?.applicationEndsAt
          : currentSession?.applicationStartsAt;
        if (nextBoundary) {
          const delay = new Date(nextBoundary).getTime() - Date.now();
          if (Number.isFinite(delay) && delay > 0) {
            boundaryTimeout = window.setTimeout(() => void checkApplicationWindow(), delay + 50);
          }
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError));
      }
    };

    void checkApplicationWindow();
    const poll = window.setInterval(() => void checkApplicationWindow(), 30_000);
    return () => {
      active = false;
      window.clearInterval(poll);
      if (boundaryTimeout !== undefined) window.clearTimeout(boundaryTimeout);
    };
  }, []);

  if (error) {
    return <div className="application-banner-error" role="alert">
      Application availability could not be checked. {error}
    </div>;
  }
  if (!session) return null;

  const academicYear = `${session.year}/${Number(session.year) + 1}`;
  const message = `Applications are open for the ${academicYear} academic session — apply now`;

  return <Link className="application-status-banner" to="/apply" aria-label={message}>
    <span className="application-status-track" aria-hidden="true">
      <span>{message}</span>
      <span>{message}</span>
    </span>
  </Link>;
}
