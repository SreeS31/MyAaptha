'use client';
import {notificationsRead, useNotificationCount} from '../lib/notification-count';
import {formatDateTime} from '../lib/date-display';

import {displayCopy} from '../lib/display-copy';
import InfoTip from '../components/InfoTip';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AppNotification,
  fetchNotificationPreferences,
  fetchNotifications,
  hasAuthSession,
  isUnauthorizedError,
  markAllNotificationsRead,
  markNotificationRead,
  NotificationPreferences,
  updateNotificationPreferences,
} from '../lib/api';

const preferenceLabels: Array<[keyof NotificationPreferences, string]> = [
  ['messagesEnabled', 'Direct messages'], ['circlesEnabled', 'Circle messages'],
  ['socialEnabled', 'Likes and comments'], ['relationshipsEnabled', 'Relationships'],
  ['callsEnabled', 'Calls'], ['invitationsEnabled', 'Invitations'],
];
const channelLabels: Array<[keyof NotificationPreferences, string]> = [
  ['pushEnabled', 'Push'], ['emailEnabled', 'Email'], ['smsEnabled', 'SMS'],
];

export default function NotificationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const count = useNotificationCount();
  const version = useRef(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState('');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const visible = items.filter(item => {
    if (unreadOnly && item.readAt) return false;
    const text = [item.title, item.body, item.type.replaceAll('_', ' ')].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const invalidate = useCallback(() => { version.current++; }, []);
  const load = useCallback(async () => {
    if (!hasAuthSession()) { router.replace('/auth'); return; }
    const current = ++version.current;
    setLoading(true);
    try {
      const data = await fetchNotifications();
      if (current !== version.current) return;
      setItems(data);
      setListError('');
    } catch (caught) {
      if (current !== version.current) return;
      if (isUnauthorizedError(caught)) router.replace('/auth');
      else setListError('Could not refresh notifications. Please try again.');
    } finally {
      if (current === version.current) setLoading(false);
    }
  }, [router]);
  useEffect(() => {
    void load();
    return invalidate;
  }, [load, count, invalidate]);
  useEffect(() => {
    if (!hasAuthSession()) return;
    let active = true;
    void fetchNotificationPreferences().then(data => {
      if (active) setPreferences(data);
    }).catch(caught => {
      if (!active) return;
      if (isUnauthorizedError(caught)) router.replace('/auth');
      else setError('Could not load preferences. Reload the page to try again.');
    });
    return () => { active = false; };
  }, [router]);
  const open = async (item?: AppNotification) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (!item || !item.readAt) {
        if (item) await markNotificationRead(item.id);
        else await markAllNotificationsRead();
        notificationsRead();
        await load();
      }
      if (item?.actionUrl && /^\/(?![\/\\])/.test(item.actionUrl)) {
        router.push(item.actionUrl as Parameters<typeof router.push>[0]);
      }
    } catch (caught) {
      if (isUnauthorizedError(caught)) router.replace('/auth');
      else setError('Could not mark as read. Please try again.');
    } finally { setBusy(false); }
  };
  const toggle = (key: keyof NotificationPreferences) => setPreferences(current => current ? { ...current, [key]: !current[key] } : current);
  const save = async () => { if (!preferences) return; setSaving(true); setError(''); try { setPreferences(await updateNotificationPreferences(preferences)); } catch (caught) { setError((caught as Error).message); } finally { setSaving(false); } };
  return <main className="container notifications-page">
    <header className="network-header"><div><div className="inline-help-heading"><h1>Notifications</h1><InfoTip label="About Notifications">Messages, calls, social activity, circles, and relationship updates.</InfoTip></div></div><div className="network-actions"><button className="btn btn-secondary" disabled={busy} onClick={() => void open()}>Mark all read</button><Link href="/dashboard" className="btn btn-secondary">Dashboard</Link></div></header>
    {error && <p role="alert" className="network-message error-message">{error}</p>}
    {preferences && <section className="card notification-preferences"><div><h2>Notification preferences</h2><p>Choose the activity and delivery channels you want.</p></div><fieldset disabled={saving}><legend>Notify me about</legend>{preferenceLabels.map(([key, label]) => <label key={key}><input type="checkbox" checked={preferences[key]} onChange={() => toggle(key)} />{label}</label>)}</fieldset><fieldset disabled={saving}><legend>Delivery channels</legend>{channelLabels.map(([key, label]) => <label key={key}><input type="checkbox" checked={preferences[key]} onChange={() => toggle(key)} />{label}</label>)}</fieldset><button className="btn btn-primary" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save preferences'}</button></section>}
    <section className="card network-actions" aria-label="Filter notifications">
      <input type="search" aria-label="Search recent notifications" placeholder="Search recent notifications"
        value={query} onChange={event => setQuery(event.target.value)} />
      <label><input type="checkbox" checked={unreadOnly} onChange={event => setUnreadOnly(event.target.checked)} /> Unread only</label>
      <button className="btn btn-secondary" disabled={loading || busy} onClick={() => void load()}>Refresh</button>
      <span role="status">{loading ? 'Refreshing…' : (visible.length + ' of ' + items.length + ' recent notifications')}</span>
    </section>
    {listError && <p role="alert">{listError}</p>}
    <section className="notification-list" aria-busy={loading}>{visible.map(item => <button disabled={busy} key={item.id} className={`card notification-item ${item.readAt ? '' : 'unread'}`} onClick={() => void open(item)}><span className="notification-icon">{item.type === 'DIRECT_MESSAGE' ? '✉' : item.type === 'CALL' ? '☎' : item.type.startsWith('SOCIAL') ? '♥' : '●'}</span><span><strong>{item.title}</strong><small>{item.body}</small><time>{formatDateTime(item.createdAt)}</time></span>{!item.readAt && <i />}</button>)}{!visible.length && !loading && !listError && <p className="card social-empty">{items.length ? "No matching notifications." : displayCopy.noNotifications}</p>}</section>
  </main>;
}
