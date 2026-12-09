import mongoose from 'mongoose';
import { integrationEventIntentSchema } from './Integration.js';

const { Schema } = mongoose;

const applicationSchema = new Schema(
  {
    applicant: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    applicationCode: { type: String, required: true, unique: true },
    applicantFullName: { type: String, required: true, trim: true, maxlength: 120 },
    applicantCnicEncrypted: { type: String, required: true, select: false },
    applicantCnicLookup: { type: String, required: true, select: false },
    address: { type: String, required: true, trim: true, maxlength: 500 },
    residencyStatus: { type: String, enum: ['Resident', 'NonResident'], required: true },
    guestCount: { type: Number, required: true, min: 1, max: 50 },
    mobileNumber: { type: String, required: true },
    email: { type: String, trim: true, lowercase: true, default: null },
    brideName: { type: String, required: true, trim: true, maxlength: 120 },
    groomName: { type: String, required: true, trim: true, maxlength: 120 },
    brideMaritalStatus: { type: String, required: true },
    groomMaritalStatus: { type: String, required: true },
    recommendedBy: { type: String, trim: true, maxlength: 120, default: '' },
    requestedDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    slotStartTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    slotEndTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    consentAcceptedAt: { type: Date, required: true },
    consentPolicyVersion: { type: String, required: true },
    feeAmountPkr: { type: Number, required: true, min: 0 },
    applicationState: {
      type: String,
      enum: ['Draft', 'PendingApproval', 'ChangesRequested', 'Rejected', 'Approved', 'Cancelled', 'Expired'],
      default: 'PendingApproval',
      required: true
    },
    paymentState: {
      type: String,
      enum: ['NotDue', 'AwaitingPayment', 'ProofSubmitted', 'UnderReview', 'Verified', 'Rejected', 'Expired'],
      default: 'NotDue',
      required: true
    },
    bookingState: {
      type: String,
      enum: ['Held', 'Confirmed', 'CancelledByApplicant', 'CancelledByMosque', 'Rescheduled', 'Completed', 'NoShow', 'Expired'],
      default: 'Held',
      required: true
    },
    documentState: {
      type: String,
      enum: ['NotStarted', 'InProgress', 'UnderReview', 'ChangesRequested', 'Complete'],
      default: 'NotStarted',
      required: true
    },
    ceremonyState: {
      type: String,
      enum: ['NotScheduled', 'Scheduled', 'Arrived', 'Conducted', 'InProgress', 'Completed', 'NoShow', 'Cancelled'],
      default: 'NotScheduled',
      required: true
    },
    certificateState: {
      type: String,
      enum: ['NotIssued', 'Arrived', 'Collected'],
      default: 'NotIssued',
      required: true
    },
    paymentDeadlineAt: { type: Date, default: null },
    holdExpiresAt: { type: Date, default: null },
    feeVersionSnapshot: { type: Number, required: true },
    advanceExceptionApproved: { type: Boolean, default: false },
    advanceExceptionReason: { type: String, default: null, maxlength: 1000 },
    pendingIntegrationEvents: { type: [integrationEventIntentSchema], default: [], select: false }
  },
  { timestamps: true, versionKey: false }
);
applicationSchema.index({ applicant: 1, createdAt: -1 });
applicationSchema.index({ applicationState: 1, createdAt: -1 });
applicationSchema.index({ 'pendingIntegrationEvents.intentId': 1 });
applicationSchema.index({
  'pendingIntegrationEvents.aggregateType': 1,
  'pendingIntegrationEvents.aggregateId': 1,
  'pendingIntegrationEvents.occurredAt': 1
});

const bookingSchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true },
    slotDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    timezone: { type: String, required: true, default: 'Asia/Karachi' },
    state: { type: String, enum: ['Held', 'Confirmed', 'Cancelled', 'Completed', 'NoShow'], required: true },
    isActive: { type: Boolean, required: true, default: true },
    holdExpiresAt: { type: Date, default: null },
    pendingIntegrationEvents: { type: [integrationEventIntentSchema], default: [], select: false }
  },
  { timestamps: true, versionKey: false }
);
bookingSchema.index(
  { slotDate: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
bookingSchema.index(
  { application: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);
bookingSchema.index({ application: 1, createdAt: -1 });
bookingSchema.index({ 'pendingIntegrationEvents.intentId': 1 });
bookingSchema.index({
  'pendingIntegrationEvents.aggregateType': 1,
  'pendingIntegrationEvents.aggregateId': 1,
  'pendingIntegrationEvents.occurredAt': 1
});

const paymentSchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
    method: { type: String, enum: ['BankTransfer', 'EasyPaisa', 'SadaPay', 'Cash'], default: null },
    transactionReference: { type: String, trim: true, maxlength: 120, default: null },
    amountPkr: { type: Number, required: true, min: 0 },
    state: {
      type: String,
      enum: ['NotDue', 'AwaitingPayment', 'ProofSubmitted', 'UnderReview', 'Verified', 'Rejected', 'Expired'],
      required: true
    },
    proofStorageKey: { type: String, default: null, select: false },
    proofOriginalName: { type: String, default: null },
    proofMimeType: { type: String, default: null },
    proofSizeBytes: { type: Number, default: null },
    submittedAt: { type: Date, default: null },
    submittedBeforeDeadline: { type: Boolean, default: false },
    rejectionReason: { type: String, default: null, maxlength: 1000 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null, maxlength: 1000 },
    pendingIntegrationEvents: { type: [integrationEventIntentSchema], default: [], select: false }
  },
  { timestamps: true, versionKey: false }
);
paymentSchema.index({ 'pendingIntegrationEvents.intentId': 1 });
paymentSchema.index({
  'pendingIntegrationEvents.aggregateType': 1,
  'pendingIntegrationEvents.aggregateId': 1,
  'pendingIntegrationEvents.occurredAt': 1
});

const documentSchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
    slotKey: { type: String, required: true },
    frontStorageKey: { type: String, default: null, select: false },
    frontOriginalName: { type: String, default: null },
    frontMimeType: { type: String, default: null },
    frontSizeBytes: { type: Number, default: null, min: 1 },
    backStorageKey: { type: String, default: null, select: false },
    backOriginalName: { type: String, default: null },
    backMimeType: { type: String, default: null },
    backSizeBytes: { type: Number, default: null, min: 1 },
    state: { type: String, enum: ['Submitted', 'UnderReview', 'Verified', 'Rejected'], required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null, maxlength: 1000 },
    pendingIntegrationEvents: { type: [integrationEventIntentSchema], default: [], select: false }
  },
  { timestamps: true, versionKey: false }
);
documentSchema.index({ application: 1, slotKey: 1 }, { unique: true });
documentSchema.index({ 'pendingIntegrationEvents.intentId': 1 });
documentSchema.index({
  'pendingIntegrationEvents.aggregateType': 1,
  'pendingIntegrationEvents.aggregateId': 1,
  'pendingIntegrationEvents.occurredAt': 1
});

const ceremonySchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
    state: { type: String, enum: ['Scheduled', 'Arrived', 'Conducted', 'InProgress', 'Completed', 'NoShow', 'Cancelled'], required: true },
    conductedBy: { type: String, trim: true, default: '' },
    notes: { type: String, maxlength: 2000, default: '' },
    completedAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);

const certificateSchema = new Schema(
  {
    application: { type: Schema.Types.ObjectId, ref: 'Application', required: true, unique: true },
    storageKey: { type: String, required: true, select: false },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    state: { type: String, enum: ['Ready', 'Delivered'], required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deliveredAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);

const scheduleSchema = new Schema(
  {
    kind: { type: String, enum: ['Weekly', 'Holiday', 'SpecialClosure'], required: true },
    weekday: { type: Number, min: 0, max: 6, default: null },
    date: { type: String, match: /^\d{4}-\d{2}-\d{2}$/, default: null },
    isOpen: { type: Boolean, required: true, default: true },
    intervals: [{
      startTime: { type: String, required: true },
      endTime: { type: String, required: true }
    }],
    note: { type: String, trim: true, maxlength: 500, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { timestamps: true, versionKey: false }
);
scheduleSchema.index({ kind: 1, weekday: 1, date: 1 }, { unique: true });

const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    action: { type: String, required: true, maxlength: 120 },
    entityType: { type: String, required: true, maxlength: 80 },
    entityId: { type: Schema.Types.ObjectId, default: null },
    changes: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: null },
    requestId: { type: String, default: null }
  },
  { timestamps: true, versionKey: false }
);
auditLogSchema.index({ createdAt: -1 });

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { timestamps: true, versionKey: false }
);

export const Application = mongoose.model('Application', applicationSchema);
export const Booking = mongoose.model('Booking', bookingSchema);
export const Payment = mongoose.model('Payment', paymentSchema);
export const ApplicationDocument = mongoose.model('ApplicationDocument', documentSchema);
export const Ceremony = mongoose.model('Ceremony', ceremonySchema);
export const Certificate = mongoose.model('Certificate', certificateSchema);
export const Schedule = mongoose.model('Schedule', scheduleSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export const SystemSetting = mongoose.model('SystemSetting', settingsSchema);
