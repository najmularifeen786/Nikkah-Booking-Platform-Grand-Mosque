import { useCallback, useEffect, useState } from 'react';
import { adminService } from '../../services/domainServices';
import { Alert, Button, Card, FormField, LoadingState } from '../../components/common/UIPrimitives';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function AdminScheduleSettingsPage() {
  const [schedule, setSchedule] = useState(null);
  const [blockedSlots, setBlockedSlots] = useState([]);
  const [settings, setSettings] = useState(null);
  const [blockForm, setBlockForm] = useState({ type: 'Holiday', date: '', allDay: true, reason: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [schRes, setRes] = await Promise.all([adminService.getSchedule(), adminService.getSettings()]);
      setSchedule(schRes.schedule);
      setBlockedSlots(schRes.blockedSlots || []);
      setSettings(setRes.settings);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveSettings = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await adminService.updateSettings({
        currentFeeAmount: settings.currentFeeAmount
      });
      setMsg({ type: 'success', text: 'Settings updated. Fee changes apply only to future applications.' });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const updateDay = (weekday, update) => {
    setSchedule((current) => ({
      ...current,
      weeklySchedule: current.weeklySchedule.map((day) => day.weekday === weekday ? update(day) : day)
    }));
  };

  const saveSchedule = async (e) => {
    e.preventDefault();
    setMsg(null);
    setSavingSchedule(true);
    try {
      await adminService.updateSchedule({ weeklySchedule: schedule.weeklySchedule });
      setMsg({ type: 'success', text: 'Weekly operating hours saved.' });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setSavingSchedule(false);
    }
  };

  const addBlocked = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await adminService.addBlockedSlot(blockForm);
      setBlockForm({ type: 'Holiday', date: '', allDay: true, reason: '' });
      setMsg({ type: 'success', text: 'Closure saved.' });
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  const removeBlocked = async (id) => {
    setMsg(null);
    try {
      await adminService.deleteBlockedSlot(id);
      await load();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <Alert type="error" onRetry={load}>{error}</Alert>;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Schedule, Closures &amp; Policy Settings</h1>
      {msg && <Alert type={msg.type}>{msg.text}</Alert>}

      {settings && (
        <Card title="Booking Fee & Configurable Policy Placeholders" subtitle={`Current Fee Version: v${settings.currentFeeVersion}`}>
          <form onSubmit={saveSettings} className="grid gap-4 sm:grid-cols-2 items-end">
            <FormField id="fee-amount" label="Booking Fee (PKR)" hint="Applies to new submissions only">
              <input
                id="fee-amount"
                type="number"
                min={0}
                value={settings.currentFeeAmount}
                onChange={(e) => setSettings({ ...settings, currentFeeAmount: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <p className="text-xs text-slate-500">Cash handling remains disabled pending mosque confirmation (O-04).</p>
            <Button type="submit">Save Settings</Button>
          </form>
        </Card>
      )}

      {schedule && (
        <Card title="Weekly Operating Hours (Asia/Karachi)" subtitle="Admin can enable/disable weekdays & configure hours (O-10)">
          <form onSubmit={saveSchedule} className="space-y-4">
            <p className="text-xs text-slate-600">
              No operating hours are assumed. Enter the mosque-approved times; appointments are divided into 30-minute slots.
            </p>
            <div className="space-y-3">
              {schedule.weeklySchedule.map((day) => (
                <div key={day.weekday} className="rounded-lg border border-slate-200 p-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={day.isOpen}
                      onChange={(e) => updateDay(day.weekday, (current) => ({
                        ...current,
                        isOpen: e.target.checked,
                        intervals: e.target.checked
                          ? (current.intervals.length ? current.intervals : [{ startTime: '', endTime: '' }])
                          : []
                      }))}
                    />
                    {WEEKDAYS[day.weekday]}
                  </label>
                  {day.isOpen && (
                    <div className="mt-3 space-y-2 pl-6">
                      {day.intervals.map((interval, index) => (
                        <div key={`${day.weekday}-${index}`} className="flex flex-wrap items-end gap-2">
                          <FormField id={`schedule-${day.weekday}-${index}-start`} label={index === 0 ? 'Opens' : 'Additional period starts'}>
                            <input
                              id={`schedule-${day.weekday}-${index}-start`}
                              type="time"
                              required
                              value={interval.startTime}
                              onChange={(e) => updateDay(day.weekday, (current) => ({
                                ...current,
                                intervals: current.intervals.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, startTime: e.target.value } : item)
                              }))}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </FormField>
                          <FormField id={`schedule-${day.weekday}-${index}-end`} label={index === 0 ? 'Closes' : 'Additional period ends'}>
                            <input
                              id={`schedule-${day.weekday}-${index}-end`}
                              type="time"
                              required
                              value={interval.endTime}
                              onChange={(e) => updateDay(day.weekday, (current) => ({
                                ...current,
                                intervals: current.intervals.map((item, itemIndex) =>
                                  itemIndex === index ? { ...item, endTime: e.target.value } : item)
                              }))}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </FormField>
                          {day.intervals.length > 1 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => updateDay(day.weekday, (current) => ({
                                ...current,
                                intervals: current.intervals.filter((_, itemIndex) => itemIndex !== index)
                              }))}
                            >
                              Remove period
                            </Button>
                          )}
                        </div>
                      ))}
                      {day.intervals.length < 4 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => updateDay(day.weekday, (current) => ({
                            ...current,
                            intervals: [...current.intervals, { startTime: '', endTime: '' }]
                          }))}
                        >
                          Add time period
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={savingSchedule}>Save Weekly Schedule</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Holidays & Special Closures">
        <form onSubmit={addBlocked} className="grid gap-3 sm:grid-cols-4 items-end mb-4">
          <select
            value={blockForm.type}
            onChange={(e) => setBlockForm({ ...blockForm, type: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="Holiday">Holiday</option>
            <option value="SpecialClosure">SpecialClosure</option>
          </select>
          <input
            type="date"
            required
            value={blockForm.date}
            onChange={(e) => setBlockForm({ ...blockForm, date: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Reason"
            value={blockForm.reason}
            onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit">Block Date</Button>
        </form>
        <ul className="space-y-2 text-xs">
          {blockedSlots.map((b) => (
            <li key={b._id} className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span><strong>{b.date}</strong> [{b.type}] — {b.reason}</span>
              <Button size="sm" variant="danger" onClick={() => removeBlocked(b._id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
