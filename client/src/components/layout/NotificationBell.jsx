import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { notificationService } from '../../services/domainServices';
import { formatKarachiDateTime } from '../../utils/dateTime';
import { Alert, Button } from '../common/UIPrimitives';

export default function NotificationBell({ userId }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await notificationService.listMine();
      setNotifications(result.notifications || []);
      setUnreadCount(result.unreadCount || 0);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    load();
    const timer = window.setInterval(load, 30_000);
    return () => window.clearInterval(timer);
  }, [userId, load]);

  const markRead = async (id) => {
    setWorking(true);
    setError(null);
    try {
      await notificationService.markRead(id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const markAllRead = async () => {
    setWorking(true);
    setError(null);
    try {
      await notificationService.markAllRead();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  if (!userId) return null;

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        className="relative"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          if (!open) load();
        }}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-[10px] leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <section
          aria-label="Notifications"
          className="absolute right-0 z-50 mt-2 w-[min(90vw,24rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
            <Button
              variant="ghost"
              size="sm"
              disabled={!unreadCount || working}
              loading={working}
              onClick={markAllRead}
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </Button>
          </header>
          {error && <div className="p-3"><Alert type="error">{error}</Alert></div>}
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 && !error && (
              <p className="p-5 text-center text-xs text-slate-500">No notifications yet.</p>
            )}
            {notifications.map((item) => (
              <article
                key={item._id}
                className={`border-b border-slate-100 px-4 py-3 ${item.readAt ? 'bg-white' : 'bg-emerald-50/60'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {item.application ? (
                      <Link
                        to={`/applications/${item.application}`}
                        onClick={() => {
                          setOpen(false);
                          if (!item.readAt) markRead(item._id);
                        }}
                        className="text-xs font-semibold text-slate-900 hover:underline"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                    )}
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">{item.message}</p>
                    <time className="mt-1 block text-[10px] text-slate-400">{formatKarachiDateTime(item.createdAt)}</time>
                  </div>
                  {!item.readAt && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={working}
                      onClick={() => markRead(item._id)}
                    >
                      Read
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
