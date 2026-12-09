import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { applicationService } from '../../services/domainServices';
import { formatKarachiDate } from '../../utils/dateTime';
import { Alert, Button, Card, EmptyState, LoadingState, StatusBadge } from '../../components/common/UIPrimitives';

export default function DashboardPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await applicationService.listMine();
      setApplications(res.applications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Nikah Applications</h1>
          <p className="text-sm text-slate-600">Track application review, payment verification, documents, and certificates.</p>
        </div>
        <Link to="/apply">
          <Button><PlusCircle className="h-4 w-4" /> New Application</Button>
        </Link>
      </div>

      {loading && <LoadingState message="Fetching your applications..." />}
      {error && <Alert type="error" title="Unable to load applications" onRetry={load}>{error}</Alert>}
      {!loading && !error && applications.length === 0 && (
        <EmptyState
          title="No Nikah applications yet"
          description="Start a new application to select an available 30-minute Nikah slot."
          action={<Link to="/apply"><Button>Book Nikah Now</Button></Link>}
        />
      )}

      {!loading && !error && applications.length > 0 && (
        <div className="grid gap-4">
          {applications.map((app) => (
            <Card
              key={app._id}
              title={`${app.applicationCode} — ${app.groomName} & ${app.brideName}`}
              subtitle={`Slot: ${formatKarachiDate(app.requestedDate)} (${app.slotStartTime}–${app.slotEndTime}) • Guests: ${app.guestCount}`}
              action={<Link to={`/applications/${app._id}`}><Button size="sm">Open Tracker</Button></Link>}
            >
              <div className="flex flex-wrap gap-2">
                <StatusBadge label="App" value={app.applicationState} />
                <StatusBadge label="Payment" value={app.paymentState} />
                <StatusBadge label="Booking" value={app.bookingState} />
                <StatusBadge label="Docs" value={app.documentsState} />
                <StatusBadge label="Ceremony" value={app.ceremonyState} />
                <StatusBadge label="Cert" value={app.certificateState} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
