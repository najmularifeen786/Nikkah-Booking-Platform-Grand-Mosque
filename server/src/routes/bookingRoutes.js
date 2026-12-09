import { Router } from 'express';
import multer from 'multer';
import { basename } from 'node:path';
import { Application, ApplicationDocument, Booking, Payment } from '../models/Domain.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  encryptApplicantCnic,
  getAvailableSlots,
  getBookingSettings,
  serializeApplication,
  validateRequestedSlot,
  writeAudit,
  createApplicationCode,
  getHoldExpiry
} from '../services/workflowService.js';
import { applicationInputSchema } from '../validation/workflowSchemas.js';
import { HttpError } from '../utils/httpError.js';
import { BUSINESS_TIMEZONE, isValidIsoDate } from '../utils/businessTime.js';
import { removeStoredProof, storePaymentProof } from '../services/privateFiles.js';
import { streamPaymentReceipt } from '../services/receipt.js';
import { notifyApplicant } from '../services/notificationService.js';
import {
  createIntegrationEventIntent,
  promoteIntegrationIntent
} from '../services/integrationService.js';

const router = Router();
router.use(requireAuth);
const paymentProofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 }
});

function assertCanAccess(req, application) {
  const isApplicant = req.user.role === 'Applicant';
  if (isApplicant && String(application.applicant) !== String(req.user._id)) {
    throw new HttpError(404, 'Application not found.');
  }
}

function paymentResponse(payment) {
  if (!payment) return null;
  const result = payment.toObject ? payment.toObject() : payment;
  delete result.proofStorageKey;
  result.status = result.state;
  result.rejectionReason = result.rejectionReason || result.reviewNote || null;
  return result;
}

function proofMetadataSchema(body) {
  const method = ['BankTransfer', 'EasyPaisa', 'SadaPay'].includes(body.method) ? body.method : null;
  const transactionReference = typeof body.transactionReference === 'string'
    ? body.transactionReference.trim()
    : '';
  if (!method || transactionReference.length < 2 || transactionReference.length > 120) {
    throw new HttpError(400, 'Choose a supported payment method and provide a valid transaction reference.');
  }
  return { method, transactionReference };
}

router.get('/slots/available', asyncHandler(async (req, res) => {
  res.json(await getAvailableSlots(String(req.query.date || '')));
}));

router.get('/slots/calendar', asyncHandler(async (req, res) => {
  const month = String(req.query.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, 'Month must use YYYY-MM format.');
  const [year, monthNumber] = month.split('-').map(Number);
  if (monthNumber < 1 || monthNumber > 12) throw new HttpError(400, 'Invalid month.');
  const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const days = [];
  for (let day = 1; day <= dayCount; day += 1) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    if (!isValidIsoDate(date)) continue;
    try {
      const { slots } = await getAvailableSlots(date);
      days.push({ date, availableCount: slots.filter((slot) => slot.status === 'Available').length });
    } catch (error) {
      if (error.status === 400) {
        days.push({ date, availableCount: 0 });
      } else {
        throw error;
      }
    }
  }
  res.json({ month, timezone: BUSINESS_TIMEZONE, days });
}));

router.post('/applications', asyncHandler(async (req, res) => {
  const input = applicationInputSchema.parse(req.body);
  const now = new Date();
  await validateRequestedSlot(input.requestedDate, input.slotStartTime, input.slotEndTime, now);
  const settings = await getBookingSettings();
  const pii = encryptApplicantCnic(input.applicantCnic.trim());

  const application = new Application({
    applicant: req.user._id,
    applicationCode: 'PENDING',
    applicantFullName: input.applicantFullName,
    ...pii,
    address: input.address,
    residencyStatus: input.residencyStatus,
    guestCount: input.guestCount,
    mobileNumber: input.mobileNumber,
    email: input.email?.trim().toLowerCase() || null,
    brideName: input.brideName,
    groomName: input.groomName,
    brideMaritalStatus: input.brideMaritalStatus,
    groomMaritalStatus: input.groomMaritalStatus,
    recommendedBy: input.recommendedBy || '',
    requestedDate: input.requestedDate,
    slotStartTime: input.slotStartTime,
    slotEndTime: input.slotEndTime,
    consentAcceptedAt: now,
    consentPolicyVersion: settings.policyVersion,
    feeAmountPkr: settings.currentFeeAmount,
    feeVersionSnapshot: settings.currentFeeVersion,
    applicationState: 'PendingApproval',
    paymentState: 'NotDue',
    bookingState: 'Held',
    holdExpiresAt: getHoldExpiry(now)
  });
  application.applicationCode = createApplicationCode(application._id, input.requestedDate);
  const integrationIntent = createIntegrationEventIntent({
    eventType: 'application.submitted',
    idempotencyKey: `application.submitted:${application._id}`,
    aggregateType: 'Application',
    aggregateId: application._id,
    requiresBooking: true,
    payload: {
      applicationCode: application.applicationCode,
      requestedDate: application.requestedDate,
      slotStartTime: application.slotStartTime,
      slotEndTime: application.slotEndTime
    },
    notification: {
      user: application.applicant,
      application: application._id,
      eventType: 'application.submitted',
      title: 'Application received',
      message: `We received application ${application.applicationCode}. Your selected slot is held while mosque staff review the application.`
    }
  });
  application.pendingIntegrationEvents.push(integrationIntent);
  await application.save();

  try {
    await Booking.create({
      application: application._id,
      slotDate: input.requestedDate,
      startTime: input.slotStartTime,
      endTime: input.slotEndTime,
      timezone: BUSINESS_TIMEZONE,
      state: 'Held',
      isActive: true,
      holdExpiresAt: application.holdExpiresAt
    });
  } catch (error) {
    await Application.deleteOne({ _id: application._id });
    if (error.code === 11000) {
      throw new HttpError(409, 'That slot was just booked. Refresh availability and choose another slot.');
    }
    throw error;
  }

  await writeAudit(req, {
    action: 'application.submitted',
    entityType: 'Application',
    entityId: application._id,
    changes: { applicationCode: application.applicationCode, holdExpiresAt: application.holdExpiresAt }
  });
  await promoteIntegrationIntent({
    sourceModel: Application,
    aggregateId: application._id,
    intentId: integrationIntent.intentId
  });
  res.status(201).json({ application: serializeApplication(application) });
}));

router.get('/applications/my', asyncHandler(async (req, res) => {
  const applications = await Application.find({ applicant: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ applications: applications.map((application) => ({
    ...application,
    documentsState: application.documentState,
    feeAmountSnapshot: application.feeAmountPkr,
    readyForNikah: application.paymentState === 'Verified' && application.documentState === 'Complete'
  })) });
}));

router.patch('/applications/:id/resubmit', asyncHandler(async (req, res) => {
  const input = applicationInputSchema.parse(req.body);
  const application = await Application.findOne({
    _id: req.params.id,
    applicant: req.user._id,
    applicationState: 'ChangesRequested',
    holdExpiresAt: { $gt: new Date() }
  });
  if (!application) throw new HttpError(409, 'This application is no longer accepting corrections.');
  if (
    application.requestedDate !== input.requestedDate ||
    application.slotStartTime !== input.slotStartTime ||
    application.slotEndTime !== input.slotEndTime
  ) {
    throw new HttpError(400, 'Applicants cannot change their selected date or reschedule the booking.');
  }

  const settings = await getBookingSettings();
  const pii = encryptApplicantCnic(input.applicantCnic.trim());
  const updated = await Application.findOneAndUpdate(
    {
      _id: application._id,
      applicationState: 'ChangesRequested',
      holdExpiresAt: { $gt: new Date() }
    },
    {
      $set: {
        applicantFullName: input.applicantFullName,
        ...pii,
        address: input.address,
        residencyStatus: input.residencyStatus,
        guestCount: input.guestCount,
        mobileNumber: input.mobileNumber,
        email: input.email?.trim().toLowerCase() || null,
        brideName: input.brideName,
        groomName: input.groomName,
        brideMaritalStatus: input.brideMaritalStatus,
        groomMaritalStatus: input.groomMaritalStatus,
        recommendedBy: input.recommendedBy || '',
        consentAcceptedAt: new Date(),
        consentPolicyVersion: settings.policyVersion,
        applicationState: 'PendingApproval'
      }
    },
    { new: true, runValidators: true }
  );
  if (!updated) throw new HttpError(409, 'The application hold expired while saving corrections.');
  await writeAudit(req, {
    action: 'application.corrections_resubmitted',
    entityType: 'Application',
    entityId: updated._id
  });
  await notifyApplicant(updated, {
    eventType: 'application.corrections_resubmitted',
    title: 'Corrections received',
    message: `Your corrected application ${updated.applicationCode} was resubmitted for mosque staff review.`
  });
  res.json({ application: serializeApplication(updated) });
}));

router.get('/applications/:id/payment', asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id);
  if (!application) throw new HttpError(404, 'Application not found.');
  assertCanAccess(req, application);
  const payment = await Payment.findOne({ application: application._id });
  res.json({
    payment: paymentResponse(payment),
    feeAmountSnapshot: application.feeAmountPkr,
    paymentDeadlineAt: application.paymentDeadlineAt
  });
}));

router.get('/applications/:id/receipt', asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id);
  if (!application) throw new HttpError(404, 'Application not found.');
  assertCanAccess(req, application);
  const payment = await Payment.findOne({ application: application._id });
  if (!payment || payment.state !== 'Verified') throw new HttpError(409, 'A verified payment receipt is not available.');
  streamPaymentReceipt(res, application, payment);
}));

router.get('/applications/:id', asyncHandler(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .select('+applicantCnicEncrypted +applicantCnicLookup');
  if (!application) throw new HttpError(404, 'Application not found.');
  assertCanAccess(req, application);

  const payment = await Payment.findOne({ application: application._id });
  const documents = ['Applicant', 'Admin'].includes(req.user.role)
    ? await ApplicationDocument.find({ application: application._id })
      .select('+frontStorageKey +backStorageKey')
      .sort({ slotKey: 1 })
      .lean()
    : [];
  const serializedDocuments = documents.map((document) => {
    const hasFrontFile = Boolean(document.frontStorageKey);
    const hasBackFile = Boolean(document.backStorageKey);
    delete document.frontStorageKey;
    delete document.backStorageKey;
    document.frontFilePresent = hasFrontFile;
    document.backFilePresent = hasBackFile;
    document.rejectionReason = document.state === 'Rejected' ? document.reviewNote : null;
    return document;
  });
  res.json({
    application: serializeApplication(application, { revealCnic: true }),
    payment: paymentResponse(payment),
    documents: serializedDocuments
  });
}));

router.post('/applications/:id/cancel', asyncHandler(async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : '';
  const current = await Application.findOne({
    _id: req.params.id,
    applicant: req.user._id,
    applicationState: { $in: ['PendingApproval', 'ChangesRequested', 'Approved'] },
    bookingState: { $in: ['Held', 'Confirmed', 'Rescheduled'] }
  });
  if (!current) throw new HttpError(409, 'This application cannot be cancelled in its current state.');
  const nextPaymentState = current.paymentState === 'Verified'
    ? 'Verified'
    : ['AwaitingPayment', 'UnderReview', 'Rejected'].includes(current.paymentState)
      ? 'Rejected'
      : current.paymentState;
  const application = await Application.findOneAndUpdate(
    {
      _id: req.params.id,
      applicant: req.user._id,
      applicationState: { $in: ['PendingApproval', 'ChangesRequested', 'Approved'] },
      bookingState: { $in: ['Held', 'Confirmed', 'Rescheduled'] },
      paymentState: current.paymentState
    },
    {
      $set: {
        applicationState: 'Cancelled',
        bookingState: 'CancelledByApplicant',
        paymentState: nextPaymentState,
        holdExpiresAt: null
      }
    },
    { new: true }
  );
  if (!application) throw new HttpError(409, 'This application cannot be cancelled in its current state.');

  await Booking.updateOne(
    { application: application._id, isActive: true },
    { $set: { isActive: false, state: 'Cancelled', holdExpiresAt: null } }
  );
  await Payment.updateOne(
    { application: application._id, state: { $in: ['AwaitingPayment', 'Rejected', 'UnderReview'] } },
    {
      $set: {
        state: 'Rejected',
        rejectionReason: 'Application cancelled by applicant; the fee is non-refundable.'
      }
    }
  );
  await writeAudit(req, {
    action: 'application.cancelled_by_applicant',
    entityType: 'Application',
    entityId: application._id,
    reason: reason || null
  });
  await notifyApplicant(application, {
    eventType: 'application.cancelled_by_applicant',
    title: 'Booking cancelled',
    message: `Application ${application.applicationCode} was cancelled and its slot released. The fee is non-refundable.`
  });
  res.json({ application: serializeApplication(application), feeRefunded: false });
}));

router.post('/applications/:id/payment/proof', paymentProofUpload.single('proof'), asyncHandler(async (req, res) => {
  const { method, transactionReference } = proofMetadataSchema(req.body);
  const now = new Date();
  const application = await Application.findOne({
    _id: req.params.id,
    applicant: req.user._id,
    applicationState: 'Approved',
    paymentState: { $in: ['AwaitingPayment', 'Rejected'] },
    paymentDeadlineAt: { $gt: now }
  });
  if (!application) throw new HttpError(409, 'The application is not accepting payment proof or its payment deadline has passed.');
  if (!req.file) throw new HttpError(400, 'Payment proof file is required.');

  const stored = await storePaymentProof(req.file);
  const priorPayment = await Payment.findOne({ application: application._id }).select('+proofStorageKey');
  const previousPaymentState = application.paymentState;
  const integrationIntent = createIntegrationEventIntent({
    eventType: 'payment.proof_submitted',
    idempotencyKey: `payment.proof_submitted:${application._id}:${now.toISOString()}`,
    aggregateType: 'Application',
    aggregateId: application._id,
    payload: { applicationCode: application.applicationCode },
    notification: {
      user: application.applicant,
      application: application._id,
      eventType: 'payment.proof_submitted',
      title: 'Payment proof received',
      message: `Payment proof for application ${application.applicationCode} was received. Your slot remains reserved while staff verify it.`
    }
  });
  const heldApplication = await Application.findOneAndUpdate(
    {
      _id: application._id,
      applicationState: 'Approved',
      paymentState: { $in: ['AwaitingPayment', 'Rejected'] },
      paymentDeadlineAt: { $gt: now }
    },
    {
      $set: { paymentState: 'UnderReview' },
      $push: { pendingIntegrationEvents: integrationIntent }
    },
    { new: true }
  );
  if (!heldApplication) {
    await removeStoredProof(stored.storageKey);
    throw new HttpError(409, 'Payment state changed. Reload the application and try again.');
  }

  try {
    await Payment.findOneAndUpdate(
      { application: application._id },
      {
        $set: {
          amountPkr: application.feeAmountPkr,
          state: 'UnderReview',
          method,
          transactionReference,
          proofStorageKey: stored.storageKey,
          proofOriginalName: basename(req.file.originalname).slice(0, 200),
          proofMimeType: stored.mimeType,
          proofSizeBytes: stored.sizeBytes,
          submittedAt: now,
          submittedBeforeDeadline: true,
          rejectionReason: null,
          reviewNote: null,
          reviewedBy: null,
          reviewedAt: null
        },
        $setOnInsert: { application: application._id }
      },
      { upsert: true, new: true, runValidators: true }
    );
  } catch (error) {
    await Application.updateOne(
      { _id: application._id, paymentState: 'UnderReview' },
      {
        $set: { paymentState: previousPaymentState },
        $pull: { pendingIntegrationEvents: { intentId: integrationIntent.intentId } }
      }
    );
    await removeStoredProof(stored.storageKey);
    throw error;
  }

  const stillEligible = await Application.exists({
    _id: application._id,
    applicationState: 'Approved',
    paymentState: 'UnderReview'
  });
  if (!stillEligible) {
    await Payment.updateOne(
      { application: application._id, proofStorageKey: stored.storageKey },
      { $set: { state: 'Rejected', rejectionReason: 'Application was cancelled during proof submission.' } }
    );
    await Application.updateOne(
      { _id: application._id },
      { $pull: { pendingIntegrationEvents: { intentId: integrationIntent.intentId } } }
    );
    await removeStoredProof(stored.storageKey);
    throw new HttpError(409, 'The application was cancelled while the proof was being submitted.');
  }

  await Booking.updateOne(
    { application: application._id, isActive: true },
    { $set: { holdExpiresAt: null } }
  );
  if (priorPayment?.proofStorageKey && priorPayment.proofStorageKey !== stored.storageKey) {
    await removeStoredProof(priorPayment.proofStorageKey);
  }
  await writeAudit(req, {
    action: 'payment.proof_submitted',
    entityType: 'Application',
    entityId: application._id,
    changes: { method, transactionReference, submittedAt: now }
  });
  await promoteIntegrationIntent({
    sourceModel: Application,
    aggregateId: application._id,
    intentId: integrationIntent.intentId
  });
  res.status(201).json({ paymentState: 'UnderReview', submittedBeforeDeadline: true });
}));

export default router;
