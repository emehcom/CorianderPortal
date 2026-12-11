import { useEffect, useState } from 'react';
import { Bell, Megaphone } from 'lucide-react';
import { api, type ApiResponse } from '../../services/api';
import type { Announcement } from '../../types';
import { getErrorMessage } from '../../utils/getErrorMessage';

interface PushConfig {
  enabled: boolean;
  publicKey: string | null;
}

function decodeApplicationServerKey(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = window.atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function supportsPushNotifications() {
  return 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
}

export default function AnnouncementInbox() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [pushConfig, setPushConfig] = useState<PushConfig | null>(null);
  const [hasSubscription, setHasSubscription] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pushBusy, setPushBusy] = useState(false);
  const [error, setError] = useState('');
  const [pushError, setPushError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.get<ApiResponse<{ announcements: Announcement[] }>>('/announcements')
      .then(({ data }) => {
        if (!cancelled) setAnnouncements(data.data.announcements);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    api.get<ApiResponse<{ push: PushConfig }>>('/push/config')
      .then(({ data }) => {
        if (!cancelled) setPushConfig(data.data.push);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setPushError(getErrorMessage(requestError));
      });

    if (supportsPushNotifications()) {
      navigator.serviceWorker.getRegistration('/service-worker.js')
        .then((registration) => registration?.pushManager.getSubscription())
        .then((subscription) => {
          if (!cancelled) setHasSubscription(Boolean(subscription));
        })
        .catch((requestError: unknown) => {
          if (!cancelled) setPushError(getErrorMessage(requestError));
        });
    }

    return () => { cancelled = true; };
  }, []);

  const enablePush = async () => {
    setPushError('');
    setNotice('');
    if (!pushConfig?.enabled || !pushConfig.publicKey) {
      setPushError('Notifications are unavailable at this time.');
      return;
    }
    if (!supportsPushNotifications() || !window.isSecureContext) {
      setPushError('This browser or connection does not support secure push notifications.');
      return;
    }

    setPushBusy(true);
    try {
      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushError(permission === 'denied'
          ? 'Notifications are blocked for this site. Allow them in your browser settings to receive announcements.'
          : 'Allow notifications to receive announcements when this site is closed.');
        return;
      }

      const registration = await navigator.serviceWorker.register('/service-worker.js');
      const subscription = await registration.pushManager.getSubscription()
        ?? await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationServerKey(pushConfig.publicKey),
        });
      await api.post('/push/subscriptions', subscription.toJSON());
      setHasSubscription(true);
      setNotice('Push notifications are enabled for this browser.');
    } catch (requestError) {
      setPushError(getErrorMessage(requestError));
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    setPushError('');
    setNotice('');
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/service-worker.js');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await api.delete('/push/subscriptions', { data: { endpoint: subscription.endpoint } });
        await subscription.unsubscribe();
      }
      setHasSubscription(false);
      setNotice('Push notifications were turned off for this browser.');
    } catch (requestError) {
      setPushError(getErrorMessage(requestError));
    } finally {
      setPushBusy(false);
    }
  };

  return <section className="data-panel announcement-center">
    <div className="panel-heading">
      <div><div className="section-label">School updates</div><h2>Announcements</h2></div>
      <Megaphone size={20} aria-hidden="true" />
    </div>
    <section className="push-notification-panel" aria-label="Push notification settings">
      <div className="push-notification-copy">
        <Bell size={19} aria-hidden="true" />
        <div><b>Get school updates when you’re away</b><p>Allow browser notifications to receive announcements. Linked parents can also receive absence alerts.</p></div>
      </div>
      {pushError && <div className="notice error" role="alert">{pushError}</div>}
      {notice && <div className="notice success" role="status">{notice}</div>}
      {pushConfig?.enabled && (supportsPushNotifications()
        ? <button className="button button-outline" type="button" disabled={pushBusy} onClick={() => void (hasSubscription ? disablePush() : enablePush())}>
          {pushBusy ? 'Updating…' : hasSubscription ? 'Turn off notifications' : 'Enable push notifications'}
        </button>
        : <p className="push-notification-status">This browser does not support web push notifications.</p>)}
      {supportsPushNotifications() && Notification.permission === 'denied' && <p className="push-notification-status">Notifications are blocked in this browser. Change the site permission in browser settings to enable them.</p>}
    </section>
    {error && <div className="notice error" role="alert">{error}</div>}
    {loading ? <p className="empty-state">Loading announcements…</p>
      : announcements.length === 0 ? <p className="empty-state">There are no active announcements for your account.</p>
        : <div className="announcement-inbox-list">{announcements.map((announcement) => (
          <article className="announcement-inbox-item" key={announcement.id}>
            <div className="announcement-inbox-item-heading"><Megaphone size={17} aria-hidden="true" /><b>School announcement</b></div>
            <p>{announcement.message}</p>
            <small>Available until {new Date(announcement.expiresAt).toLocaleString()}</small>
          </article>
        ))}</div>}
  </section>;
}
