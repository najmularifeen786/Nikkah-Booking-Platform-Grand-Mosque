import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';

const { Schema } = mongoose;

export const INTEGRATION_EVENT_TYPES = [
  'application.submitted',
  'application.approved',
  'application.rejected',
  'payment.proof_submitted',
  'payment.verified',
  'payment.rejected',
  'documents.verified',
  'documents.rejected',
  'booking.rescheduled',
  'ceremony.reminder_due',
  'documents.arrived',
  'documents.collected',
  'support.handoff_requested'
];

const inAppNotificationIntentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    application: { type: Schema.Types.ObjectId, ref: 'Application', default: null },
    eventType: { type: String, required: true, maxlength: 100 },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 }
  },
  { _id: false, versionKey: false }
);

export const integrationEventIntentSchema = new Schema(
  {
    intentId: { type: String, required: true, default: randomUUID, maxlength: 36 },
    idempotencyKey: { type: String, required: true, maxlength: 200 },
    eventType: { type: String, enum: INTEGRATION_EVENT_TYPES, required: true },
    occurredAt: { type: Date, required: true, default: Date.now },
    aggregateType: { type: String, enum: ['Application', 'SupportEscalation'], required: true },
    aggregateId: { type: Schema.Types.ObjectId, required: true },
    payload: { type: Schema.Types.Mixed, required: true, default: {} },
    inAppStatus: { type: String, enum: ['Pending', 'Skipped'], default: 'Pending' },
    requiresBooking: { type: Boolean, default: false },
    notification: { type: inAppNotificationIntentSchema, default: null }
  },
  { _id: false, versionKey: false }
);

const deliverySchema = new Schema(
  {
    channel: { type: String, enum: ['InApp', 'WhatsApp', 'Email'], required: true },
    status: { type: String, enum: ['Pending', 'ProviderAccepted', 'Delivered', 'Failed', 'Skipped'], required: true },
    providerMessageId: { type: String, maxlength: 200, default: null },
    retryCount: { type: Number, min: 0, default: 0 },
    lastAttemptNumber: { type: Number, min: 0, default: 0 },
    lastCallbackId: { type: String, maxlength: 36, default: null },
    firstAttemptAt: { type: Date, default: null },
    lastAttemptAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    lastError: { type: String, maxlength: 500, default: null }
  },
  { _id: false, versionKey: false }
);

const integrationEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true, default: randomUUID, maxlength: 36 },
    idempotencyKey: { type: String, required: true, unique: true, maxlength: 200 },
    eventType: { type: String, enum: INTEGRATION_EVENT_TYPES, required: true },
    occurredAt: { type: Date, required: true, default: Date.now },
    aggregateType: { type: String, enum: ['Application', 'SupportEscalation'], required: true },
    aggregateId: { type: Schema.Types.ObjectId, required: true },
    payload: { type: Schema.Types.Mixed, required: true, default: {} },
    dispatchStatus: {
      type: String,
      enum: ['Pending', 'Processing', 'WebhookAccepted', 'Failed'],
      required: true,
      default: 'Pending'
    },
    attemptCount: { type: Number, min: 0, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date, default: null },
    leaseToken: { type: String, maxlength: 36, default: null },
    lastError: { type: String, maxlength: 500, default: null },
    dispatchedAt: { type: Date, default: null },
    deliveries: {
      type: [deliverySchema],
      default: () => [
        { channel: 'InApp', status: 'Pending' },
        { channel: 'WhatsApp', status: 'Pending' },
        { channel: 'Email', status: 'Pending' }
      ]
    }
  },
  { timestamps: true, versionKey: false }
);

integrationEventSchema.index({ dispatchStatus: 1, nextAttemptAt: 1, createdAt: 1 });
integrationEventSchema.index({ dispatchStatus: 1, lockedUntil: 1 });
integrationEventSchema.index({ aggregateType: 1, aggregateId: 1, occurredAt: -1 });

export const IntegrationEvent = mongoose.model('IntegrationEvent', integrationEventSchema);

const integrationDeliveryCallbackSchema = new Schema(
  {
    eventId: { type: String, required: true, maxlength: 36 },
    channel: { type: String, enum: ['WhatsApp', 'Email'], required: true },
    callbackId: { type: String, required: true, maxlength: 36 },
    attemptNumber: { type: Number, required: true, min: 1, max: 1000 },
    status: { type: String, enum: ['ProviderAccepted', 'Delivered', 'Failed'], required: true },
    providerMessageId: { type: String, maxlength: 200, default: null },
    deliveredAt: { type: Date, default: null },
    error: { type: String, maxlength: 500, default: null },
    receivedAt: { type: Date, required: true, default: Date.now }
  },
  { timestamps: true, versionKey: false }
);
integrationDeliveryCallbackSchema.index(
  { eventId: 1, channel: 1, callbackId: 1 },
  { unique: true }
);
integrationDeliveryCallbackSchema.index({ eventId: 1, channel: 1, attemptNumber: -1 });

export const IntegrationDeliveryCallback = mongoose.model(
  'IntegrationDeliveryCallback',
  integrationDeliveryCallbackSchema
);
