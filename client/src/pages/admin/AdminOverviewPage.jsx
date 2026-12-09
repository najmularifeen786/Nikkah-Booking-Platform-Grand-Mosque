import { useCallback, useEffect, useState } from 'react';
import { adminService } from '../../services/domainServices';
import { Alert, Card, LoadingState } from '../../components/common/UIPrimitives';

export default function AdminOverviewPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sumRes = await adminService.getDashboardSummary();
      setSummary(sumRes.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState message="Loading admin dashboard..." />;
  if (error) return <Alert type="error" title="Dashboard Error" onRetry={load}>{error}</Alert>;

  const cards = [
    { label: 'Pending Applications', value: summary?.pendingApproval ?? 0 },
    { label: 'Awaiting Payment', value: summary?.awaitingPayment ?? 0 },
    { label: 'Payment Proof Queue', value: summary?.paymentProofQueue ?? 0 },
    { label: 'Confirmed Bookings', value: summary?.confirmedBookings ?? 0 },
    { label: "Today's Nikah", value: summary?.todaysNikah ?? 0 },
    { label: 'Missing / Unverified Docs', value: summary?.missingDocuments ?? 0 },
    { label: 'Certificates Pending', value: summary?.certificatesPending ?? 0 },
    { label: 'Awaiting Delivery of Documents', value: summary?.awaitingDocumentDelivery ?? 0 }
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Mosque Admin Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <p className="text-xs font-medium text-slate-500">{c.label}</p>
            <p className="mt-2 text-2xl font-bold text-mosque-emerald">{c.value}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
