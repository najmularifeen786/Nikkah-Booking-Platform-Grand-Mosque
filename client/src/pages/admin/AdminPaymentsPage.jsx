import { useCallback, useEffect, useState } from 'react';
import { adminService } from '../../services/domainServices';
import { formatKarachiDateTime } from '../../utils/dateTime';
import { Alert, Button, Card, EmptyState, LoadingState, Modal, StatusBadge } from '../../components/common/UIPrimitives';

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rejectItem, setRejectItem] = useState(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState(null);
  const [activeAction, setActiveAction] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getPaymentQueue();
      setPayments(res.payments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleVerify = async (id) => {
    setActionError(null);
    setActiveAction(id);
    try {
      await adminService.verifyPayment(id);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActiveAction(null);
    }
  };

  const handleReject = async () => {
    setActionError(null);
    setActiveAction(rejectItem._id);
    try {
      await adminService.rejectPayment(rejectItem._id, reason);
      setRejectItem(null);
      setReason('');
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActiveAction(null);
    }
  };

  const downloadProof = async (payment) => {
    setActionError(null);
    setActiveAction(payment._id);
    try {
      const blob = await adminService.getPaymentProofBlob(payment._id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = payment.proofOriginalName || `payment-proof-${payment._id}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Payment Verification Queue</h1>
      {actionError && <Alert type="error">{actionError}</Alert>}
      {loading && <LoadingState />}
      {error && <Alert type="error" onRetry={load}>{error}</Alert>}
      {!loading && !error && payments.length === 0 && (
        <EmptyState title="Payment queue is empty" description="No payment proofs currently awaiting manual verification." />
      )}
      <div className="space-y-3">
        {payments.map((p) => (
          <Card
            key={p._id}
            title={`App: ${p.applicationId?.applicationCode || p.applicationId} — PKR ${p.amountSnapshot}`}
            subtitle={`Method: ${p.method} • Ref: ${p.transactionReference} • Submitted: ${formatKarachiDateTime(p.submittedAt)}`}
            action={<StatusBadge value={p.status} />}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>Submitted before deadline: <strong>{p.submittedBeforeDeadline ? 'Yes (Slot Protected)' : 'No'}</strong></span>
              <div className="flex gap-2">
                <Button size="sm" loading={activeAction === p._id} onClick={() => handleVerify(p._id)}>
                  Verify &amp; Issue Receipt
                </Button>
                <Button size="sm" variant="secondary" loading={activeAction === p._id} onClick={() => downloadProof(p)}>
                  View Proof
                </Button>
                <Button size="sm" variant="danger" onClick={() => setRejectItem(p)}>Reject</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={Boolean(rejectItem)} onClose={() => setRejectItem(null)} title="Reject Payment Proof">
        <div className="space-y-4">
          <textarea
            rows={3}
            placeholder="Mandatory rejection reason..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectItem(null)}>Cancel</Button>
            <Button variant="danger" disabled={!reason.trim()} onClick={handleReject}>Confirm Reject</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
