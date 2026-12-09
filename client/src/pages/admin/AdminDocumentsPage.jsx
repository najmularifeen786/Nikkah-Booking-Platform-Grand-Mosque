import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { adminService } from '../../services/domainServices';
import { Alert, Button, Card, EmptyState, LoadingState, Modal, StatusBadge } from '../../components/common/UIPrimitives';

export default function AdminDocumentsPage() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rejectDoc, setRejectDoc] = useState(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState(null);
  const [workingId, setWorkingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getDocumentQueue();
      setApps(res.applications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const viewPrivateFile = async (docId, side) => {
    try {
      const blob = await adminService.getDocumentFileBlob(docId, side);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const verify = async (docId) => {
    setWorkingId(docId);
    setActionError(null);
    try {
      await adminService.verifyDocument(docId);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Identity Document Review (8 CNIC Slots)</h1>
      {actionError && <Alert type="error">{actionError}</Alert>}
      {loading && <LoadingState />}
      {error && <Alert type="error" onRetry={load}>{error}</Alert>}
      {!loading && !error && apps.length === 0 && (
        <EmptyState title="No applications with documents" description="Uploaded identity documents will appear here for review." />
      )}
      <div className="space-y-4">
        {apps.map((app) => (
          <Card
            key={app._id}
            title={`${app.applicationCode} — ${app.applicantFullName}`}
            action={<StatusBadge label="Docs" value={app.documentsState} />}
          >
            {!app.documents?.length ? (
              <p className="text-xs text-slate-500">No document records uploaded yet.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {app.documents.map((doc) => (
                  <div key={doc._id} className="rounded border border-slate-200 p-3 text-xs space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">{doc.expectedPersonLabel || doc.slotKey}</span>
                      <StatusBadge value={doc.state} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {doc.frontFilePresent && (
                        <Button size="sm" variant="secondary" onClick={() => viewPrivateFile(doc._id, 'front')}>
                          <Eye className="h-3.5 w-3.5" /> Front
                        </Button>
                      )}
                      {doc.backFilePresent && (
                        <Button size="sm" variant="secondary" onClick={() => viewPrivateFile(doc._id, 'back')}>
                          <Eye className="h-3.5 w-3.5" /> Back
                        </Button>
                      )}
                      {doc.rejectionReason && <span className="text-red-700">{doc.rejectionReason}</span>}
                      {['Submitted', 'UnderReview'].includes(doc.state) && (
                        <>
                          <Button size="sm" loading={workingId === doc._id} onClick={() => verify(doc._id)}>
                            Verify
                          </Button>
                          <Button size="sm" variant="danger" disabled={workingId === doc._id} onClick={() => setRejectDoc(doc)}>
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      <Modal open={Boolean(rejectDoc)} onClose={() => setRejectDoc(null)} title="Reject Document Slot">
        <div className="space-y-4">
          <textarea
            rows={3}
            placeholder="Mandatory rejection reason (e.g., blurry CNIC back)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          {actionError && <Alert type="error">{actionError}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectDoc(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!reason.trim() || Boolean(workingId)}
              loading={Boolean(workingId)}
              onClick={async () => {
                setWorkingId(rejectDoc._id);
                setActionError(null);
                try {
                  await adminService.rejectDocument(rejectDoc._id, reason);
                  setRejectDoc(null);
                  setReason('');
                  await load();
                } catch (err) {
                  setActionError(err.message);
                } finally {
                  setWorkingId(null);
                }
              }}
            >
              Confirm Reject
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
