import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, Upload } from 'lucide-react';
import { applicationService } from '../../services/domainServices';
import { DOCUMENT_SLOTS } from '../../constants/mosqueContent';
import { formatKarachiDate, formatKarachiDateTime, getRemainingCountdown, maskCnic } from '../../utils/dateTime';
import { Alert, Button, Card, FormField, LoadingState, Modal, StatusBadge } from '../../components/common/UIPrimitives';

export default function ApplicationTrackingPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionMsg, setActionMsg] = useState(null);

  // Payment upload state
  const [txRef, setTxRef] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BankTransfer');
  const [proofFile, setProofFile] = useState(null);
  const [uploadingPayment, setUploadingPayment] = useState(false);
  const [uploadingDocumentSlot, setUploadingDocumentSlot] = useState(null);

  // Cancel modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await applicationService.getById(id);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    if (!proofFile) {
      setActionMsg({ type: 'error', text: 'Please select a payment proof image or PDF.' });
      return;
    }
    setUploadingPayment(true);
    setActionMsg(null);
    try {
      const fd = new FormData();
      fd.append('method', paymentMethod);
      fd.append('transactionReference', txRef);
      fd.append('proof', proofFile);
      await applicationService.uploadPaymentProof(id, fd);
      setActionMsg({ type: 'success', text: 'Payment proof submitted. Your slot remains reserved during verification.' });
      await load();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setUploadingPayment(false);
    }
  };

  const handleDocUpload = async (slotKey, frontFile, backFile) => {
    if (!frontFile && !backFile) {
      setActionMsg({ type: 'error', text: `Select front and/or back file for ${slotKey}.` });
      return;
    }
    setActionMsg(null);
    setUploadingDocumentSlot(slotKey);
    try {
      const fd = new FormData();
      if (frontFile) fd.append('front', frontFile);
      if (backFile) fd.append('back', backFile);
      await applicationService.uploadDocumentSlot(id, slotKey, fd);
      setActionMsg({ type: 'success', text: `Uploaded documents for ${slotKey}.` });
      await load();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setUploadingDocumentSlot(null);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await applicationService.cancelByApplicant(id, cancelReason);
      setCancelOpen(false);
      setActionMsg({ type: 'info', text: 'Booking cancelled and slot released. Fee is non-refundable.' });
      await load();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setCancelling(false);
    }
  };

  const triggerDownload = async (fn, filename) => {
    try {
      const blob = await fn();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const extensionByMime = {
        'application/pdf': 'pdf',
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp'
      };
      const downloadName = filename.includes('.')
        ? filename
        : `${filename}.${extensionByMime[blob.type] || 'pdf'}`;
      a.download = downloadName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  if (loading) return <LoadingState message="Loading application tracker..." />;
  if (error) return <div className="mx-auto max-w-4xl p-6"><Alert type="error" onRetry={load}>{error}</Alert></div>;
  if (!data?.application) return null;

  const { application: app, payment, documents = [] } = data;
  const canCancel = ['Held', 'Confirmed', 'Rescheduled'].includes(app.bookingState);
  const canUploadProof =
    app.applicationState === 'Approved' && ['AwaitingPayment', 'Rejected'].includes(app.paymentState);
  const canUploadDocuments =
    ['PendingApproval', 'ChangesRequested', 'Approved'].includes(app.applicationState) &&
    ['Held', 'Confirmed', 'Rescheduled'].includes(app.bookingState) &&
    !['Conducted', 'Completed', 'NoShow', 'Cancelled'].includes(app.ceremonyState);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-mosque-emerald">{app.applicationCode}</p>
          <h1 className="text-2xl font-bold text-slate-900">
            {app.groomName} &amp; {app.brideName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Applicant: {app.applicantFullName} ({maskCnic(app.applicantCnic)}) • Guests: {app.guestCount}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {app.paymentState === 'Verified' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => triggerDownload(() => applicationService.downloadReceipt(id), `Receipt-${app.applicationCode}.pdf`)}
            >
              <Download className="h-4 w-4" /> Receipt
            </Button>
          )}
          {canCancel && (
            <Button variant="danger" size="sm" onClick={() => setCancelOpen(true)}>
              Cancel Booking
            </Button>
          )}
        </div>
      </div>

      {actionMsg && <Alert type={actionMsg.type}>{actionMsg.text}</Alert>}
      {app.applicationState === 'ChangesRequested' && (
        <Alert type="warning" title="Corrections requested">
          Review the staff note and resubmit the corrected application before the existing slot hold expires.
          <div className="mt-3">
            <Link to={`/apply?resubmit=${app._id}`} className="font-semibold underline">
              Correct application
            </Link>
          </div>
        </Alert>
      )}

      {app.certificateState === 'Arrived' && (
        <Alert type="success" title="Certificate has arrived">
          Your Nikah certificate is available for collection from the mosque. Please visit the mosque office and present your application ID.
        </Alert>
      )}

      <Card title="Separated Case States (SRS Section 17)" subtitle="Applicants cannot reschedule directly">
        <div className="flex flex-wrap gap-2.5">
          <StatusBadge label="Application" value={app.applicationState} />
          <StatusBadge label="Payment" value={app.paymentState} />
          <StatusBadge label="Booking" value={app.bookingState} />
          <StatusBadge label="Documents" value={app.documentsState} />
          <StatusBadge label="Ceremony" value={app.ceremonyState} />
          <StatusBadge
            label="Certificate"
            value={app.certificateState}
            colorOverride={app.certificateState === 'Arrived' ? 'bg-emerald-100 text-emerald-800' : undefined}
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 text-xs text-slate-600 border-t border-slate-100 pt-3">
          <div>
            <strong>Selected Slot:</strong> {formatKarachiDate(app.requestedDate)} ({app.slotStartTime}–{app.slotEndTime})
          </div>
          <div>
            <strong>Fee Snapshot:</strong> PKR {app.feeAmountSnapshot?.toLocaleString()} (v{app.feeVersionSnapshot})
          </div>
          <div>
            <strong>Ready for Nikah:</strong> {app.readyForNikah ? 'Yes' : 'Not yet'}
          </div>
        </div>
      </Card>

      {canUploadProof && (
        <Card
          title="Payment Instructions & Proof Upload"
          subtitle={
            app.paymentDeadlineAt
              ? `48-hour deadline: ${formatKarachiDateTime(app.paymentDeadlineAt)} (${getRemainingCountdown(app.paymentDeadlineAt)})`
              : ''
          }
        >
          <Alert type="warning" title="Mosque Payment Instructions (Configurable — O-04)">
            Pay <strong>PKR {app.feeAmountSnapshot?.toLocaleString()}</strong> via mosque-approved bank/wallet channel and
            upload transaction proof below before the deadline.
          </Alert>
          {payment?.rejectionReason && (
            <Alert type="error" title="Previous Proof Rejected" className="mt-3">
              {payment.rejectionReason}
            </Alert>
          )}
          <form onSubmit={handlePaymentSubmit} className="mt-4 grid gap-4 sm:grid-cols-3 items-end">
            <FormField id="pay-method" label="Payment Method" required>
              <select
                id="pay-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="BankTransfer">Bank Transfer</option>
                <option value="EasyPaisa">EasyPaisa</option>
                <option value="SadaPay">SadaPay</option>
              </select>
            </FormField>
            <FormField id="pay-ref" label="Transaction Reference" required>
              <input
                id="pay-ref"
                type="text"
                required
                value={txRef}
                onChange={(e) => setTxRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </FormField>
            <FormField id="pay-file" label="Proof Image / PDF" required>
              <input
                id="pay-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                className="w-full text-xs"
              />
            </FormField>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" loading={uploadingPayment}>
                <Upload className="h-4 w-4" /> Submit Payment Proof
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="8 Identity Document Checklist (4 Groom Side, 4 Bride Side)">
        <div className="grid gap-4 md:grid-cols-2">
          {DOCUMENT_SLOTS.map((slot) => {
            const doc = documents.find((d) => d.slotKey === slot.key);
            return (
              <DocumentSlotCard
                key={slot.key}
                slot={slot}
                doc={doc}
                canUpload={canUploadDocuments}
                uploading={uploadingDocumentSlot === slot.key}
                onUpload={(front, back) => handleDocUpload(slot.key, front, back)}
              />
            );
          })}
        </div>
      </Card>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Confirm Booking Cancellation">
        <div className="space-y-4">
          <Alert type="warning">
            Cancelling immediately releases your slot. The booking fee (PKR {app.feeAmountSnapshot}) is{' '}
            <strong>non-refundable</strong>.
          </Alert>
          <FormField id="cancel-reason" label="Reason (Optional)">
            <textarea
              id="cancel-reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep Booking</Button>
            <Button variant="danger" loading={cancelling} onClick={handleCancel}>Confirm Cancellation</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function DocumentSlotCard({ slot, doc, canUpload, uploading, onUpload }) {
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const state = doc?.state || 'Required';

  return (
    <div className="rounded-lg border border-slate-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-900">{doc?.expectedPersonLabel || slot.defaultLabel}</p>
          {slot.openNote && <p className="text-[11px] text-amber-700">{slot.openNote}</p>}
        </div>
        <StatusBadge value={state} />
      </div>
      {doc?.rejectionReason && (
        <p className="text-xs text-red-600 bg-red-50 rounded px-2 py-1">Rejected: {doc.rejectionReason}</p>
      )}
      {(doc?.frontFilePresent || doc?.backFilePresent) && (
        <p className="text-xs text-slate-500">
          {[
            doc.frontFilePresent && 'Front uploaded',
            doc.backFilePresent && 'Back uploaded'
          ].filter(Boolean).join(' · ')}
        </p>
      )}
      {canUpload && state !== 'Verified' && (
        <div className="grid gap-2 text-xs">
          <label className="block">
            <span className="text-slate-600">Front Image:</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFront(e.target.files?.[0] || null)} className="mt-1 block w-full" />
          </label>
          <label className="block">
            <span className="text-slate-600">Back Image:</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setBack(e.target.files?.[0] || null)} className="mt-1 block w-full" />
          </label>
          <Button size="sm" variant="secondary" loading={uploading} disabled={uploading || (!front && !back)} onClick={() => onUpload(front, back)}>
            <Upload className="h-3.5 w-3.5" /> Upload {slot.key}
          </Button>
        </div>
      )}
    </div>
  );
}
