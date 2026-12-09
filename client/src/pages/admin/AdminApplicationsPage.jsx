import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminService, slotService } from '../../services/domainServices';
import { useAuth } from '../../context/AuthContext';
import { formatKarachiDate } from '../../utils/dateTime';
import { Alert, Button, Card, EmptyState, LoadingState, Modal, StatusBadge } from '../../components/common/UIPrimitives';

export default function AdminApplicationsPage() {
  const { user } = useAuth();
  const [apps, setApps] = useState([]);
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Action modals
  const [modalMode, setModalMode] = useState(null); // 'reject' | 'corrections' | 'exception' | 'reschedule'
  const [activeApp, setActiveApp] = useState(null);
  const [reason, setReason] = useState('');
  const [newDate, setNewDate] = useState('');
  const [replacementSlots, setReplacementSlots] = useState([]);
  const [newSlot, setNewSlot] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.listApplications({ q: search, applicationState: stateFilter });
      setApps(res.applications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, stateFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleApprove = async (id) => {
    setFeedback(null);
    try {
      await adminService.approveApplication(id);
      setFeedback({ type: 'success', text: 'Application approved. 48-hour payment deadline started.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const loadReplacementSlots = async (date) => {
    setNewDate(date);
    setNewSlot(null);
    if (!date) return;
    try {
      const res = await slotService.getAvailableSlots(date);
      setReplacementSlots((res.slots || []).filter((s) => s.status === 'Available'));
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const submitModal = async () => {
    if (!activeApp) return;
    setFeedback(null);
    try {
      if (modalMode === 'reject') await adminService.rejectApplication(activeApp._id, reason);
      if (modalMode === 'corrections') await adminService.requestCorrections(activeApp._id, reason);
      if (modalMode === 'exception') await adminService.grantAdvanceException(activeApp._id, reason);
      if (modalMode === 'reschedule') {
        await adminService.mosqueReschedule(activeApp._id, {
          newDate,
          slotStartTime: newSlot.startTime,
          slotEndTime: newSlot.endTime,
          reason
        });
      }
      setModalMode(null);
      setReason('');
      setFeedback({ type: 'success', text: 'Action completed and recorded in audit log.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">Applications Management</h1>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            placeholder="Search ID, name, date..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
          >
            <option value="">All States</option>
            <option value="PendingApproval">PendingApproval</option>
            <option value="Approved">Approved</option>
            <option value="ChangesRequested">ChangesRequested</option>
            <option value="Rejected">Rejected</option>
            <option value="Expired">Expired</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {feedback && <Alert type={feedback.type}>{feedback.text}</Alert>}
      {loading && <LoadingState />}
      {error && <Alert type="error" onRetry={load}>{error}</Alert>}
      {!loading && !error && apps.length === 0 && (
        <EmptyState title="No applications found" description="Try clearing filters or wait for new submissions." />
      )}

      <div className="space-y-3">
        {apps.map((app) => (
          <Card
            key={app._id}
            title={`${app.applicationCode} — ${app.applicantFullName}`}
            subtitle={`${app.groomName} & ${app.brideName} • ${formatKarachiDate(app.requestedDate)} (${app.slotStartTime}–${app.slotEndTime}) • Guests: ${app.guestCount}`}
            action={<Link to={`/applications/${app._id}`}><Button size="sm" variant="secondary">Details</Button></Link>}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <StatusBadge label="App" value={app.applicationState} />
                <StatusBadge label="Payment" value={app.paymentState} />
                <StatusBadge label="Booking" value={app.bookingState} />
                <StatusBadge label="Docs" value={app.documentsState} />
              </div>
              <div className="flex flex-wrap gap-2">
                {app.applicationState === 'PendingApproval' && (
                  <>
                    <Button size="sm" onClick={() => handleApprove(app._id)}>Approve</Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => { setActiveApp(app); setModalMode('corrections'); }}
                    >
                      Request Corrections
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => { setActiveApp(app); setModalMode('reject'); }}
                    >
                      Reject
                    </Button>
                  </>
                )}
                {user?.role === 'Admin' && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { setActiveApp(app); setModalMode('exception'); }}
                    >
                      15-Day Exception
                    </Button>
                    {['Held', 'Confirmed', 'Rescheduled'].includes(app.bookingState) && (
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() => { setActiveApp(app); setModalMode('reschedule'); }}
                      >
                        Mosque Reschedule
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={`Application Action: ${modalMode || ''}`}
      >
        <div className="space-y-4">
          {modalMode === 'reschedule' && (
            <>
              <Alert type="info">
                Mosque cancellation/reschedule directly assigns the replacement slot without requiring applicant confirmation.
              </Alert>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Replacement Date</label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => loadReplacementSlots(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {replacementSlots.map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    onClick={() => setNewSlot(s)}
                    className={`rounded border px-2 py-1.5 text-xs ${
                      newSlot?.startTime === s.startTime ? 'bg-mosque-emerald text-white' : 'bg-white'
                    }`}
                  >
                    {s.startTime}–{s.endTime}
                  </button>
                ))}
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mandatory Reason / Audit Note *</label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalMode(null)}>Cancel</Button>
            <Button
              disabled={!reason.trim() || (modalMode === 'reschedule' && !newSlot)}
              onClick={submitModal}
            >
              Confirm Action
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
