import mongoose from 'mongoose';
import { integrationEventIntentSchema } from './Integration.js';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    application: { type: Schema.Types.ObjectId, ref: 'Application', default: null },
    sourceEventId: { type: String, maxlength: 36, select: false },
    eventType: { type: String, required: true, maxlength: 100 },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    readAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
notificationSchema.index(
  { sourceEventId: 1 },
  { unique: true, partialFilterExpression: { sourceEventId: { $type: 'string' } } }
);

const knowledgeEntrySchema = new Schema(
  {
    category: {
      type: String,
      enum: ['Instructions', 'BookingPolicy', 'Payments', 'Documents', 'General'],
      required: true
    },
    language: { type: String, enum: ['en', 'ur', 'roman-ur'], required: true },
    question: { type: String, required: true, trim: true, maxlength: 500 },
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    isActive: { type: Boolean, default: true, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }
  },
  { timestamps: true, versionKey: false }
);
knowledgeEntrySchema.index({ isActive: 1, language: 1, category: 1 });

const escalationSchema = new Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 500 },
    conversationSummary: { type: String, trim: true, maxlength: 2500, default: '' },
    userContact: { type: String, required: true, trim: true, maxlength: 254 },
    applicationCode: { type: String, trim: true, maxlength: 80, default: null },
    status: { type: String, enum: ['Open', 'InProgress', 'Resolved'], default: 'Open', required: true },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    pendingIntegrationEvents: { type: [integrationEventIntentSchema], default: [], select: false }
  },
  { timestamps: true, versionKey: false }
);
escalationSchema.index({ status: 1, createdAt: -1 });
escalationSchema.index({ 'pendingIntegrationEvents.intentId': 1 });
escalationSchema.index({
  'pendingIntegrationEvents.aggregateType': 1,
  'pendingIntegrationEvents.aggregateId': 1,
  'pendingIntegrationEvents.occurredAt': 1
});

export const InAppNotification = mongoose.model('InAppNotification', notificationSchema);
export const KnowledgeEntry = mongoose.model('KnowledgeEntry', knowledgeEntrySchema);
export const SupportEscalation = mongoose.model('SupportEscalation', escalationSchema);
