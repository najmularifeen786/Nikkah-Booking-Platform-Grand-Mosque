import { useCallback, useEffect, useState } from 'react';
import { adminService } from '../../services/domainServices';
import { getKarachiNow } from '../../utils/dateTime';
import { Alert, Button, Card, EmptyState, LoadingState, Modal, StatusBadge } from '../../components/common/UIPrimitives';

export default function AdminCeremoniesPage() {
  const [date, setDate] = useState(() => getKarachiNow().toISODate());
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [workingId, setWorkingId] = useState(null);
  const [certificatePromptId, setCertificatePromptId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getCeremonies(date);
      setRoster(res.ceremonies || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const markStatus = async (appId, status) => {
    setWorkingId(appId);
    setActionError(null);
    try {
      await adminService.updateCeremonyStatus(appId, { status });
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  const markCertificateArrived = async (appId) => {
    setWorkingId(appId);
    setActionError(null);
    try {
      await adminService.markCertificateArrived(appId);
      setCertificatePromptId(null);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  const markCertificateCollected = async (appId) => {
    setWorkingId(appId);
    setActionError(null);
    try {
      await adminService.markCertificateCollected(appId);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">Nikah Day &amp; Certificate Workflow</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
        />
      </div>

      {actionError && <Alert type="error">{actionError}</Alert>}
      {loading && <LoadingState />}
      {error && <Alert type="error" onRetry={load}>{error}</Alert>}
      {!loading && !error && roster.length === 0 && (
        <EmptyState title="No ceremonies scheduled for this date" description="Select another date in Asia/Karachi." />
      )}

      <div className="space-y-3">
        {roster.map((item) => (
          <Card
            key={item._id}
            title={`${item.slotStartTime}–${item.slotEndTime} | ${item.applicationCode} — ${item.groomName} & ${item.brideName}`}
            subtitle={`Applicant: ${item.applicantFullName} • Guests: ${item.guestCount} • Ready: ${item.readyForNikah ? 'Yes' : 'No'}`}
            action={
              <div className="flex gap-2">
                <StatusBadge label="Ceremony" value={item.ceremonyState} />
                <StatusBadge
                  label="Cert"
                  value={item.certificateState}
                  colorOverride={item.certificateState === 'Arrived' ? 'bg-emerald-100 text-emerald-800' : undefined}
                />
              </div>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={item.ceremonyState !== 'Scheduled' || Boolean(workingId)}
                  loading={workingId === item._id && item.ceremonyState === 'Scheduled'}
                  onClick={() => markStatus(item._id, 'Arrived')}
                >
                  Arrived
                </Button>
                <Button
                  size="sm"
                  disabled={item.ceremonyState !== 'Arrived' || !item.readyForNikah || Boolean(workingId)}
                  loading={workingId === item._id && item.ceremonyState === 'Arrived'}
                  onClick={() => markStatus(item._id, 'Conducted')}
                >
                  Nikah Completed
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!['Scheduled', 'Arrived'].includes(item.ceremonyState) || Boolean(workingId)}
                  loading={workingId === item._id && ['Scheduled', 'Arrived'].includes(item.ceremonyState)}
                  onClick={() => markStatus(item._id, 'NoShow')}
                >
                  No-Show
                </Button>
              </div>
              {item.ceremonyState === 'Conducted' && item.certificateState === 'NotIssued' && (
                <Button
                  size="sm"
                  variant="gold"
                  disabled={Boolean(workingId)}
                  onClick={() => setCertificatePromptId(item._id)}
                >
                  Certificate Arrived?
                </Button>
              )}
              {item.ceremonyState === 'Conducted' && item.certificateState === 'Arrived' && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={Boolean(workingId)}
                  loading={workingId === item._id}
                  onClick={() => markCertificateCollected(item._id)}
                >
                  Mark Collected
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(certificatePromptId)}
        onClose={() => setCertificatePromptId(null)}
        title="Certificate Arrival"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">Has the Nikah certificate arrived at the mosque?</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCertificatePromptId(null)}>No</Button>
            <Button
              loading={Boolean(workingId)}
              onClick={() => markCertificateArrived(certificatePromptId)}
            >
              Yes, Certificate Arrived
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
