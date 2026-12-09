import { Router } from 'express';
import multer from 'multer';
import { basename } from 'node:path';
import {
  Application,
  ApplicationDocument,
  Booking,
  Ceremony
} from '../models/Domain.js';
import { requireAdmin, requireAuth, requireRoles } from '../middleware/requireAuth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import {
  removePrivateFile,
  resolvePrivateFile,
  storePrivateFile
} from '../services/privateFiles.js';
import { writeAudit } from '../services/workflowService.js';
import { isValidIsoDate } from '../utils/businessTime.js';
import { reasonSchema } from '../validation/workflowSchemas.js';
import { notifyApplicant } from '../services/notificationService.js';
import {
  createIntegrationEventIntent,
  promoteIntegrationIntent
} from '../services/integrationService.js';

const router = Router();
router.use(requireAuth);

const documentSlots = new Map([
  ['GroomSide1', 'Groom CNIC'],
  ['GroomSide2', "Groom's Father CNIC"],
  ['GroomSide3', 'Groom Witness 1 CNIC'],
  ['GroomSide4', 'Groom Witness 2 CNIC'],
  ['BrideSide1', 'Bride CNIC'],
  ['BrideSide2', "Bride's Father / Wali / Guardian CNIC"],
  ['BrideSide3', 'Bride Witness 1 CNIC'],
  ['BrideSide4', 'Bride Witness 2 CNIC']
]);

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 }
}).fields([
  { name: 'front', maxCount: 1 },
  { name: 'back', maxCount: 1 }
]);
function documentResponse(document) {
  const result = document.toObject ? document.toObject() : { ...document };
  const hasFrontFile = Boolean(result.frontStorageKey);
  const hasBackFile = Boolean(result.backStorageKey);
  delete result.frontStorageKey;
  delete result.backStorageKey;
  delete result.storageKey;
  result.expectedPersonLabel = documentSlots.get(result.slotKey) || result.slotKey;
  result.frontFilePresent = hasFrontFile;
  result.backFilePresent = hasBackFile;
  result.rejectionReason = result.state === 'Rejected' ? result.reviewNote : null;
  return result;
}

async function willCompleteDocuments(applicationId, verifiedSlotKey) {
  const documents = await ApplicationDocument.find({ application: applicationId })
    .select('slotKey state')
    .lean();
  const stateBySlot = new Map(documents.map((document) => [document.slotKey, document.state]));
  return [...documentSlots.keys()].every((slotKey) =>
    slotKey === verifiedSlotKey || stateBySlot.get(slotKey) === 'Verified'
  );
}

async function refreshDocumentState(applicationId) {
  const documents = await ApplicationDocument.find({ application: applicationId }).select('slotKey state').lean();
  const bySlot = new Map(documents.map((document) => [document.slotKey, document]));
  let documentState = 'NotStarted';

  if (documents.length) {
    if ([...documentSlots.keys()].every((key) => bySlot.get(key)?.state === 'Verified')) {
      documentState = 'Complete';
    } else if (documents.some((document) => document.state === 'Rejected')) {
      documentState = 'ChangesRequested';
    } else if ([...documentSlots.keys()].every((key) => bySlot.has(key))) {
      documentState = 'UnderReview';
    } else {
      documentState = 'InProgress';
    }
  }

  await Application.updateOne({ _id: applicationId }, { $set: { documentState } });
  return documentState;
}

async function findApplicationForUser(req, applicationId) {
  const application = await Application.findById(applicationId);
  if (!application) throw new HttpError(404, 'Application not found.');
  if (req.user.role === 'Applicant' && String(application.applicant) !== String(req.user._id)) {
    throw new HttpError(404, 'Application not found.');
  }
  return application;
}

function sendPrivateFile(res, next, storageKey, category, mimeType, originalName) {
  const path = resolvePrivateFile(storageKey, category);
  const safeName = basename(originalName || 'private-file').replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(path, (error) => {
    if (error && !res.headersSent) next(error);
  });
}

function ceremonyState(application, ceremony) {
  if (ceremony?.state) {
    if (ceremony.state === 'InProgress') return 'Arrived';
    if (ceremony.state === 'Completed') return 'Conducted';
    return ceremony.state;
  }
  return application.ceremonyState === 'NotScheduled' ? 'Scheduled' : application.ceremonyState;
}

router.get('/applications/:id/documents', asyncHandler(async (req, res) => {
  const application = await findApplicationForUser(req, req.params.id);
  if (req.user.role !== 'Applicant' && req.user.role !== 'Admin') {
    throw new HttpError(403, 'You do not have permission to view identity documents.');
  }
  const documents = await ApplicationDocument.find({ application: application._id })
    .select('+frontStorageKey +backStorageKey')
    .sort({ slotKey: 1 });
  res.json({ documents: documents.map(documentResponse), documentState: application.documentState });
}));

router.post(
  '/applications/:id/documents/:slotKey',
  requireRoles('Applicant'),
  documentUpload,
  asyncHandler(async (req, res) => {
    const label = documentSlots.get(req.params.slotKey);
    if (!label) throw new HttpError(400, 'Unknown identity document slot.');
    const front = req.files?.front?.[0];
    const back = req.files?.back?.[0];
    if (!front && !back) throw new HttpError(400, 'Upload at least one side of the identity document.');

    const application = await Application.findOne({
      _id: req.params.id,
      applicant: req.user._id,
      applicationState: { $in: ['PendingApproval', 'ChangesRequested', 'Approved'] },
      bookingState: { $in: ['Held', 'Confirmed', 'Rescheduled'] },
      ceremonyState: { $nin: ['Conducted', 'Completed', 'NoShow', 'Cancelled'] }
    });
    if (!application) throw new HttpError(409, 'This application is no longer accepting identity documents.');

    const stored = [];
    let persisted = false;
    try {
      if (front) stored.push({ side: 'front', ...(await storePrivateFile(front, 'identity-documents', 'Identity document')) });
      if (back) stored.push({ side: 'back', ...(await storePrivateFile(back, 'identity-documents', 'Identity document')) });

      const current = await ApplicationDocument.findOne({
        application: application._id,
        slotKey: req.params.slotKey
      }).select('+frontStorageKey +backStorageKey');
      const replacedKeys = [];
      const updates = {
        state: 'UnderReview',
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null
      };
      for (const item of stored) {
        const keyField = `${item.side}StorageKey`;
        const nameField = `${item.side}OriginalName`;
        const mimeField = `${item.side}MimeType`;
        const sizeField = `${item.side}SizeBytes`;
        if (current?.[keyField]) replacedKeys.push(current[keyField]);
        const uploadedFile = item.side === 'front' ? front : back;
        updates[keyField] = item.storageKey;
        updates[nameField] = basename(uploadedFile.originalname).slice(0, 200);
        updates[mimeField] = item.mimeType;
        updates[sizeField] = item.sizeBytes;
      }

      const document = await ApplicationDocument.findOneAndUpdate(
        { application: application._id, slotKey: req.params.slotKey },
        {
          $set: updates,
          $setOnInsert: { application: application._id, slotKey: req.params.slotKey }
        },
        { upsert: true, new: true, runValidators: true }
      ).select('+frontStorageKey +backStorageKey');
      persisted = true;

      const documentState = await refreshDocumentState(application._id);
      for (const key of replacedKeys) await removePrivateFile(key, 'identity-documents');
      await writeAudit(req, {
        action: 'document.uploaded',
        entityType: 'Application',
        entityId: application._id,
        changes: { slotKey: req.params.slotKey, sides: stored.map((item) => item.side) }
      });
      res.status(201).json({ document: documentResponse(document), documentState });
    } catch (error) {
      if (!persisted) {
        for (const item of stored) await removePrivateFile(item.storageKey, 'identity-documents');
      }
      throw error;
    }
  })
);

router.get('/documents/:id/file/:side', asyncHandler(async (req, res, next) => {
  if (!['front', 'back'].includes(req.params.side)) throw new HttpError(400, 'Choose a valid document side.');
  const document = await ApplicationDocument.findById(req.params.id)
    .select('+frontStorageKey +backStorageKey');
  if (!document) throw new HttpError(404, 'Identity document not found.');
  const application = await Application.findById(document.application).select('applicant');
  if (!application) throw new HttpError(404, 'Application not found.');
  if (req.user.role === 'Applicant' && String(application.applicant) !== String(req.user._id)) {
    throw new HttpError(404, 'Identity document not found.');
  }
  if (req.user.role !== 'Applicant' && req.user.role !== 'Admin') {
    throw new HttpError(403, 'You do not have permission to view identity documents.');
  }

  const prefix = req.params.side;
  const storageKey = document[`${prefix}StorageKey`];
  if (!storageKey) throw new HttpError(404, 'The requested side has not been uploaded.');
  sendPrivateFile(
    res,
    next,
    storageKey,
    'identity-documents',
    document[`${prefix}MimeType`],
    document[`${prefix}OriginalName`]
  );
}));

router.get('/admin/documents', requireAdmin, asyncHandler(async (_req, res) => {
  const applications = await Application.find({
    applicationState: { $nin: ['Rejected', 'Cancelled', 'Expired'] },
    documentState: { $ne: 'NotStarted' }
  }).sort({ createdAt: -1 }).limit(200).lean();
  const documents = await ApplicationDocument.find({
    application: { $in: applications.map((application) => application._id) }
  }).select('+frontStorageKey +backStorageKey').sort({ slotKey: 1 }).lean();
  const documentsByApplication = new Map();
  for (const document of documents) {
    const key = String(document.application);
    if (!documentsByApplication.has(key)) documentsByApplication.set(key, []);
    documentsByApplication.get(key).push(documentResponse(document));
  }
  res.json({
    applications: applications.map((application) => ({
      _id: application._id,
      applicationCode: application.applicationCode,
      applicantFullName: application.applicantFullName,
      documentsState: application.documentState,
      documents: documentsByApplication.get(String(application._id)) || []
    }))
  });
}));

router.post('/admin/documents/:id/verify', requireAdmin, asyncHandler(async (req, res) => {
  const currentDocument = await ApplicationDocument.findOne({
    _id: req.params.id,
    state: { $in: ['Submitted', 'UnderReview'] }
  }).select('application slotKey');
  if (!currentDocument) throw new HttpError(409, 'Document is not awaiting review or has no uploaded file.');
  const application = await Application.findById(currentDocument.application).select('applicant applicationCode');
  if (!application) throw new HttpError(404, 'Application not found.');
  const willComplete = await willCompleteDocuments(currentDocument.application, currentDocument.slotKey);
  const now = new Date();
  const integrationIntent = createIntegrationEventIntent({
    eventType: 'documents.verified',
    idempotencyKey: `documents.verified:${currentDocument._id}:${now.toISOString()}`,
    aggregateType: 'Application',
    aggregateId: currentDocument.application,
    inAppStatus: willComplete ? 'Pending' : 'Skipped',
    payload: {
      applicationCode: application.applicationCode,
      slotKey: currentDocument.slotKey
    },
    notification: willComplete
      ? {
          user: application.applicant,
          application: application._id,
          eventType: 'documents.verified',
          title: 'Identity documents verified',
          message: `All required identity document slots for application ${application.applicationCode} have been verified.`
        }
      : null
  });
  const document = await ApplicationDocument.findOneAndUpdate(
    {
      _id: req.params.id,
      state: { $in: ['Submitted', 'UnderReview'] },
      $or: [
        { frontStorageKey: { $type: 'string' } },
        { backStorageKey: { $type: 'string' } }
      ]
    },
    {
      $set: { state: 'Verified', reviewedBy: req.user._id, reviewedAt: now, reviewNote: null },
      $push: { pendingIntegrationEvents: integrationIntent }
    },
    { new: true }
  ).select('+frontStorageKey +backStorageKey');
  if (!document || (!document.frontStorageKey && !document.backStorageKey)) {
    throw new HttpError(409, 'Document is not awaiting review or has no uploaded file.');
  }
  const documentState = await refreshDocumentState(document.application);
  await writeAudit(req, {
    action: 'document.verified',
    entityType: 'Application',
    entityId: document.application,
    changes: { slotKey: document.slotKey, documentId: document._id }
  });
  await promoteIntegrationIntent({
    sourceModel: ApplicationDocument,
    aggregateId: document._id,
    intentId: integrationIntent.intentId
  });
  res.json({ document: documentResponse(document), documentState });
}));

router.post('/admin/documents/:id/reject', requireAdmin, asyncHandler(async (req, res) => {
  const { reason } = reasonSchema.parse(req.body);
  const currentDocument = await ApplicationDocument.findOne({
    _id: req.params.id,
    state: { $in: ['Submitted', 'UnderReview', 'Verified'] }
  }).select('application slotKey');
  if (!currentDocument) throw new HttpError(409, 'Document cannot be rejected in its current state.');
  const application = await Application.findById(currentDocument.application).select('applicant applicationCode');
  if (!application) throw new HttpError(404, 'Application not found.');
  const now = new Date();
  const integrationIntent = createIntegrationEventIntent({
    eventType: 'documents.rejected',
    idempotencyKey: `documents.rejected:${currentDocument._id}:${now.toISOString()}`,
    aggregateType: 'Application',
    aggregateId: currentDocument.application,
    payload: {
      applicationCode: application.applicationCode,
      slotKey: currentDocument.slotKey
    },
    notification: {
      user: application.applicant,
      application: application._id,
      eventType: 'document.rejected',
      title: 'Identity document needs attention',
      message: `${documentSlots.get(currentDocument.slotKey) || currentDocument.slotKey} for application ${application.applicationCode} was not accepted. Review the staff note and upload a corrected file.`
    }
  });
  const document = await ApplicationDocument.findOneAndUpdate(
    { _id: req.params.id, state: { $in: ['Submitted', 'UnderReview', 'Verified'] } },
    {
      $set: { state: 'Rejected', reviewedBy: req.user._id, reviewedAt: now, reviewNote: reason },
      $push: { pendingIntegrationEvents: integrationIntent }
    },
    { new: true }
  );
  if (!document) throw new HttpError(409, 'Document cannot be rejected in its current state.');
  const documentState = await refreshDocumentState(document.application);
  await writeAudit(req, {
    action: 'document.rejected',
    entityType: 'Application',
    entityId: document.application,
    reason,
    changes: { slotKey: document.slotKey, documentId: document._id }
  });
  await promoteIntegrationIntent({
    sourceModel: ApplicationDocument,
    aggregateId: document._id,
    intentId: integrationIntent.intentId
  });
  res.json({ document: documentResponse(document), documentState });
}));

router.get('/admin/ceremonies', requireAdmin, asyncHandler(async (req, res) => {
  const date = String(req.query.date || '');
  if (!isValidIsoDate(date)) throw new HttpError(400, 'Date must use YYYY-MM-DD format.');
  const bookings = await Booking.find({
    slotDate: date,
    isActive: true,
    state: { $in: ['Held', 'Confirmed', 'Completed', 'NoShow'] }
  }).populate('application').sort({ startTime: 1 }).lean();
  const validBookings = bookings.filter((booking) =>
    booking.application && ['Approved'].includes(booking.application.applicationState)
  );
  const applicationIds = validBookings.map((booking) => booking.application._id);
  const ceremonies = await Ceremony.find({ application: { $in: applicationIds } }).lean();
  const ceremoniesByApplication = new Map(ceremonies.map((ceremony) => [String(ceremony.application), ceremony]));
  res.json({
    ceremonies: validBookings.map((booking) => {
      const application = booking.application;
      const ceremony = ceremoniesByApplication.get(String(application._id));
      return {
        _id: application._id,
        applicationCode: application.applicationCode,
        applicantFullName: application.applicantFullName,
        brideName: application.brideName,
        groomName: application.groomName,
        guestCount: application.guestCount,
        requestedDate: application.requestedDate,
        slotStartTime: booking.startTime,
        slotEndTime: booking.endTime,
        bookingState: application.bookingState,
        ceremonyState: ceremonyState(application, ceremony),
        certificateState: application.certificateState,
        readyForNikah: application.paymentState === 'Verified' && application.documentState === 'Complete'
      };
    })
  });
}));

router.post('/admin/applications/:id/ceremony/status', requireAdmin, asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!['Arrived', 'Conducted', 'NoShow'].includes(status)) {
    throw new HttpError(400, 'Choose Arrived, Conducted, or NoShow.');
  }
  const application = await Application.findById(req.params.id);
  if (!application || application.applicationState !== 'Approved') {
    throw new HttpError(404, 'Eligible application not found.');
  }
  const booking = await Booking.findOne({
    application: application._id,
    isActive: true
  });
  if (!booking) throw new HttpError(409, 'An active booking is required for ceremony updates.');
  const existing = await Ceremony.findOne({ application: application._id }).lean();
  const previousStatus = ceremonyState(application, existing);
  if (status === 'Arrived' && previousStatus !== 'Scheduled') {
    throw new HttpError(409, 'Only a scheduled ceremony can be marked as arrived.');
  }
  if (status === 'Conducted' && previousStatus !== 'Arrived') {
    throw new HttpError(409, 'Mark the applicant as arrived before recording the Nikah as conducted.');
  }
  if (status === 'Conducted' && !(application.paymentState === 'Verified' && application.documentState === 'Complete')) {
    throw new HttpError(409, 'Payment and all required identity documents must be verified before recording the Nikah as conducted.');
  }
  if (status === 'NoShow' && !['Scheduled', 'Arrived'].includes(previousStatus)) {
    throw new HttpError(409, 'This ceremony can no longer be marked as a no-show.');
  }

  const now = new Date();
  const ceremony = await Ceremony.findOneAndUpdate(
    { application: application._id },
    {
      $set: {
        state: status,
        ...(status === 'Conducted' ? { completedAt: now } : {}),
        ...(status !== 'Conducted' ? { completedAt: null } : {})
      },
      $setOnInsert: { application: application._id }
    },
    { upsert: true, new: true, runValidators: true }
  );
  const applicationBookingState = status === 'Conducted'
    ? 'Completed'
    : status === 'NoShow'
      ? 'NoShow'
      : application.bookingState;
  const bookingRecordState = status === 'Conducted'
    ? 'Completed'
    : status === 'NoShow'
      ? 'NoShow'
      : booking.state;
  const updated = await Application.findByIdAndUpdate(
    application._id,
    {
      $set: {
        ceremonyState: status,
        ...(applicationBookingState !== application.bookingState ? { bookingState: applicationBookingState } : {})
      }
    },
    { new: true }
  );
  await Booking.updateOne(
    { application: application._id, isActive: true },
    { $set: { state: bookingRecordState } }
  );
  await writeAudit(req, {
    action: `ceremony.${status.toLowerCase()}`,
    entityType: 'Application',
    entityId: application._id,
    changes: { previousStatus, status, ceremonyId: ceremony._id }
  });
  if (status === 'Conducted' || status === 'NoShow') {
    await notifyApplicant(updated, {
      eventType: `ceremony.${status.toLowerCase()}`,
      title: status === 'Conducted' ? 'Nikah recorded' : 'Ceremony marked no-show',
      message: status === 'Conducted'
        ? `The Nikah for application ${updated.applicationCode} was recorded as conducted.`
        : `The ceremony for application ${updated.applicationCode} was recorded as a no-show.`
    });
  }
  res.json({
    ceremony: { _id: ceremony._id, state: status },
    application: {
      _id: updated._id,
      ceremonyState: updated.ceremonyState,
      bookingState: updated.bookingState
    }
  });
}));

router.post(
  '/admin/applications/:id/certificate/arrived',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const application = await Application.findOne({
      _id: req.params.id,
      ceremonyState: { $in: ['Conducted', 'Completed'] },
      certificateState: 'NotIssued'
    });
    if (!application) {
      throw new HttpError(409, 'The certificate can only be marked arrived after a successful Nikah.');
    }
    const integrationIntent = createIntegrationEventIntent({
      eventType: 'documents.arrived',
      idempotencyKey: `documents.arrived:${application._id}`,
      aggregateType: 'Application',
      aggregateId: application._id,
      payload: { applicationCode: application.applicationCode },
      notification: {
        user: application.applicant,
        application: application._id,
        eventType: 'certificate.arrived',
        title: 'Nikah certificate arrived',
        message: `The Nikah certificate for application ${application.applicationCode} has arrived at the mosque. Please visit the mosque office to collect it.`
      }
    });
    const updated = await Application.findOneAndUpdate(
      { _id: application._id, ceremonyState: { $in: ['Conducted', 'Completed'] }, certificateState: 'NotIssued' },
      {
        $set: { certificateState: 'Arrived' },
        $push: { pendingIntegrationEvents: integrationIntent }
      },
      { new: true }
    );
    if (!updated) throw new HttpError(409, 'The certificate can only be marked arrived after a successful Nikah.');
    await writeAudit(req, {
      action: 'certificate.arrived',
      entityType: 'Application',
      entityId: updated._id,
      changes: { certificateState: 'Arrived' }
    });
    await promoteIntegrationIntent({
      sourceModel: Application,
      aggregateId: updated._id,
      intentId: integrationIntent.intentId
    });
    res.json({ certificateState: updated.certificateState });
  })
);

router.post(
  '/admin/applications/:id/certificate/collected',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const current = await Application.findOne({
      _id: req.params.id,
      ceremonyState: { $in: ['Conducted', 'Completed'] },
      certificateState: 'Arrived'
    }).select('applicant applicationCode');
    if (!current) {
      throw new HttpError(409, 'The certificate must be marked arrived before it can be marked collected.');
    }
    const integrationIntent = createIntegrationEventIntent({
      eventType: 'documents.collected',
      idempotencyKey: `documents.collected:${current._id}`,
      aggregateType: 'Application',
      aggregateId: current._id,
      payload: { applicationCode: current.applicationCode },
      notification: {
        user: current.applicant,
        application: current._id,
        eventType: 'certificate.collected',
        title: 'Nikah certificate collected',
        message: `The Nikah certificate for application ${current.applicationCode} has been marked as collected from the mosque.`
      }
    });
    const application = await Application.findOneAndUpdate(
      {
        _id: req.params.id,
        ceremonyState: { $in: ['Conducted', 'Completed'] },
        certificateState: 'Arrived'
      },
      {
        $set: { certificateState: 'Collected' },
        $push: { pendingIntegrationEvents: integrationIntent }
      },
      { new: true }
    );
    if (!application) {
      throw new HttpError(409, 'The certificate must be marked arrived before it can be marked collected.');
    }
    await writeAudit(req, {
      action: 'certificate.collected',
      entityType: 'Application',
      entityId: application._id,
      changes: { certificateState: 'Collected' }
    });
    await promoteIntegrationIntent({
      sourceModel: Application,
      aggregateId: application._id,
      intentId: integrationIntent.intentId
    });
    res.json({ certificateState: application.certificateState });
  })
);

export default router;
