import { randomUUID } from 'node:crypto';
import { Application, ApplicationDocument, Booking, Payment } from '../models/Domain.js';
import { InAppNotification, SupportEscalation } from '../models/Communication.js';
import {
  IntegrationDeliveryCallback,
  IntegrationEvent,
  INTEGRATION_EVENT_TYPES
} from '../models/Integration.js';
import { HttpError } from '../utils/httpError.js';

const payloadFields = {
  'application.submitted': ['applicationCode', 'requestedDate', 'slotStartTime', 'slotEndTime'],
  'application.approved': ['applicationCode'],
  'application.rejected': ['applicationCode'],
  'payment.proof_submitted': ['applicationCode'],
  'payment.verified': ['applicationCode'],
  'payment.rejected': ['applicationCode', 'status'],
  'documents.verified': ['applicationCode', 'slotKey', 'documentState'],
  'documents.rejected': ['applicationCode', 'slotKey'],
  'booking.rescheduled': ['applicationCode', 'requestedDate', 'slotStartTime', 'slotEndTime'],
  'ceremony.reminder_due': ['applicationCode', 'requestedDate', 'slotStartTime', 'slotEndTime'],
  'documents.arrived': ['applicationCode'],
  'documents.collected': ['applicationCode'],
  'support.handoff_requested': ['escalationId']
};

const callbackStatusRank = {
  Pending: 0,
  ProviderAccepted: 1,
  Failed: 2,
  Delivered: 3
};

function safePayload(eventType, payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Integration event payload must be an object.');
  }
  const allowedFields = payloadFields[eventType];
  const unsupported = Object.keys(payload).filter((key) => !allowedFields.includes(key));
  if (unsupported.length) {
    throw new TypeError(`Unsupported integration payload field: ${unsupported[0]}.`);
  }
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value !== 'string' || value.length > 200) {
      throw new TypeError(`Integration payload field ${key} must be a short string.`);
    }
  }
  return { ...payload };
}

function safeNotification(notification) {
  if (!notification) return null;
  if (
    !notification.user ||
    !notification.eventType ||
    typeof notification.title !== 'string' ||
    typeof notification.message !== 'string' ||
    notification.title.length > 160 ||
    notification.message.length > 1000
  ) {
    throw new TypeError('Invalid in-app notification intent.');
  }
  return {
    user: notification.user,
    application: notification.application || null,
    eventType: notification.eventType,
    title: notification.title,
    message: notification.message
  };
}

export function createIntegrationEventIntent(input) {
  if (!INTEGRATION_EVENT_TYPES.includes(input.eventType)) {
    throw new TypeError('Unsupported integration event type.');
  }
  if (!input.idempotencyKey || input.idempotencyKey.length > 200) {
    throw new TypeError('A valid integration event idempotency key is required.');
  }
  return {
    intentId: randomUUID(),
    idempotencyKey: input.idempotencyKey,
    eventType: input.eventType,
    occurredAt: input.occurredAt || new Date(),
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    payload: safePayload(input.eventType, input.payload),
    inAppStatus: input.inAppStatus || (input.eventType === 'ceremony.reminder_due' ? 'Skipped' : 'Pending'),
    requiresBooking: Boolean(input.requiresBooking),
    notification: safeNotification(input.notification)
  };
}

export async function createIntegrationEvent(input, { model = IntegrationEvent } = {}) {
  if (!INTEGRATION_EVENT_TYPES.includes(input.eventType)) {
    throw new TypeError('Unsupported integration event type.');
  }
  if (!input.idempotencyKey || input.idempotencyKey.length > 200) {
    throw new TypeError('A valid integration event idempotency key is required.');
  }
  const event = {
    idempotencyKey: input.idempotencyKey,
    eventType: input.eventType,
    occurredAt: input.occurredAt || new Date(),
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    payload: safePayload(input.eventType, input.payload),
    deliveries: [
      {
        channel: 'InApp',
        status: input.inAppStatus || (input.eventType === 'ceremony.reminder_due' ? 'Skipped' : 'Pending')
      },
      { channel: 'WhatsApp', status: 'Pending' },
      { channel: 'Email', status: 'Pending' }
    ]
  };
  try {
    return await model.create(event);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await model.findOne({ idempotencyKey: input.idempotencyKey });
    if (!existing) throw error;
    if (
      existing.eventType !== input.eventType ||
      existing.aggregateType !== input.aggregateType ||
      String(existing.aggregateId) !== String(input.aggregateId)
    ) {
      throw new Error('Integration event idempotency key was reused for a different event.');
    }
    return existing;
  }
}

async function ensureInAppNotification(intent, event, {
  notificationModel = InAppNotification,
  eventModel = IntegrationEvent
} = {}) {
  if (!intent.notification) return;
  let notification;
  try {
    notification = await notificationModel.create({
      ...intent.notification,
      sourceEventId: event.eventId
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    notification = await notificationModel.findOne({ sourceEventId: event.eventId });
    if (!notification) throw error;
  }
  await markInAppDelivery(event.eventId, notification._id, { model: eventModel });
}

export async function promoteIntegrationIntent({
  sourceModel,
  aggregateId,
  intentId,
  eventModel = IntegrationEvent,
  bookingModel = Booking,
  notificationModel = InAppNotification,
  sourceModels = [Application, Booking, Payment, ApplicationDocument, SupportEscalation]
}) {
  const source = await sourceModel
    .findOne({ _id: aggregateId, 'pendingIntegrationEvents.intentId': intentId })
    .select('+pendingIntegrationEvents');
  const intent = source?.pendingIntegrationEvents.find((item) => item.intentId === intentId);
  if (!intent) return null;
  const hasEarlierIntent = await Promise.all(sourceModels.map((model) =>
    model.exists({
      pendingIntegrationEvents: {
        $elemMatch: {
          aggregateType: intent.aggregateType,
          aggregateId: intent.aggregateId,
          occurredAt: { $lt: intent.occurredAt }
        }
      }
    })
  ));
  if (hasEarlierIntent.some(Boolean)) return null;
  const sourceIntentIndex = source.pendingIntegrationEvents.findIndex((item) => item.intentId === intentId);
  if (sourceIntentIndex > 0) return null;
  if (
    intent.requiresBooking &&
    !(await bookingModel.exists({ application: source._id }))
  ) {
    return null;
  }

  const event = await createIntegrationEvent(intent.toObject(), { model: eventModel });
  await ensureInAppNotification(intent, event, { notificationModel, eventModel });
  await sourceModel.updateOne(
    { _id: source._id, 'pendingIntegrationEvents.intentId': intentId },
    { $pull: { pendingIntegrationEvents: { intentId } } }
  );
  return event;
}

export async function recoverPendingIntegrationIntents() {
  const sources = [Application, Booking, Payment, ApplicationDocument, SupportEscalation];
  let promoted = 0;
  for (const sourceModel of sources) {
    let lastId = null;
    while (true) {
      const filter = { 'pendingIntegrationEvents.intentId': { $exists: true } };
      if (lastId) filter._id = { $gt: lastId };
      const aggregates = await sourceModel
        .find(filter)
        .select('+pendingIntegrationEvents')
        .sort({ _id: 1 })
        .limit(100)
        .lean();
      if (!aggregates.length) break;
      for (const aggregate of aggregates) {
        for (const intent of aggregate.pendingIntegrationEvents) {
          const event = await promoteIntegrationIntent({
            sourceModel,
            aggregateId: aggregate._id,
            intentId: intent.intentId
          });
          if (event) promoted += 1;
        }
      }
      lastId = aggregates[aggregates.length - 1]._id;
    }
  }
  return promoted;
}

function callbackUpdate(input, now) {
  const rank = callbackStatusRank[input.status];
  if (!rank) throw new TypeError('Unsupported integration delivery status.');
  const lowerStatuses = Object.entries(callbackStatusRank)
    .filter(([, value]) => value < rank)
    .map(([status]) => status);
  const elementFilter = input.status === 'Delivered'
    ? { channel: input.channel, status: { $ne: 'Delivered' } }
    : {
        channel: input.channel,
        status: { $ne: 'Delivered' },
        $or: [
          { lastAttemptNumber: { $lt: input.attemptNumber } },
          { lastAttemptNumber: input.attemptNumber, status: { $in: lowerStatuses } }
        ]
      };
  const filter = { eventId: input.eventId, deliveries: { $elemMatch: elementFilter } };
  const set = {
    'deliveries.$[delivery].status': input.status,
    'deliveries.$[delivery].lastCallbackId': input.callbackId,
    'deliveries.$[delivery].lastAttemptAt': now,
    'deliveries.$[delivery].lastError': input.status === 'Failed' ? input.error : null
  };
  if (input.providerMessageId) {
    set['deliveries.$[delivery].providerMessageId'] = input.providerMessageId;
  }
  if (input.status === 'Delivered') {
    set['deliveries.$[delivery].deliveredAt'] = input.deliveredAt || now;
  }
  return {
    filter,
    update: {
      $set: set,
      $max: {
        'deliveries.$[delivery].lastAttemptNumber': input.attemptNumber,
        'deliveries.$[delivery].retryCount': Math.max(0, input.attemptNumber - 1)
      }
    },
    arrayFilters: [elementFilterToArrayFilter(elementFilter)]
  };
}

function elementFilterToArrayFilter(elementFilter) {
  return Object.fromEntries(Object.entries(elementFilter).map(([key, value]) => [
    key === '$or'
      ? key
      : `delivery.${key}`,
    key === '$or'
      ? value.map((condition) => elementFilterToArrayFilter(condition))
      : value
  ]));
}

export async function recordIntegrationDelivery(input, {
  eventModel = IntegrationEvent,
  callbackModel = IntegrationDeliveryCallback,
  now = new Date()
} = {}) {
  if (!/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(input.eventId)) {
    throw new TypeError('A valid integration event ID is required.');
  }
  if (!['WhatsApp', 'Email'].includes(input.channel)) {
    throw new TypeError('Unsupported integration delivery channel.');
  }
  if (!['ProviderAccepted', 'Delivered', 'Failed'].includes(input.status)) {
    throw new TypeError('Unsupported integration delivery status.');
  }
  if (!/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(input.callbackId)) {
    throw new TypeError('A valid callback ID is required.');
  }
  if (!Number.isInteger(input.attemptNumber) || input.attemptNumber < 1 || input.attemptNumber > 1000) {
    throw new TypeError('A valid delivery attempt number is required.');
  }
  const eventExists = await eventModel.findOne({ eventId: input.eventId });
  if (!eventExists) return null;
  if (!eventExists.deliveries.some((delivery) => delivery.channel === input.channel)) {
    throw new HttpError(400, 'Delivery channel is not configured for this event.');
  }

  const callback = {
    eventId: input.eventId,
    channel: input.channel,
    callbackId: input.callbackId,
    attemptNumber: input.attemptNumber,
    status: input.status,
    providerMessageId: input.providerMessageId || null,
    deliveredAt: input.status === 'Delivered' ? input.deliveredAt || now : null,
    error: input.status === 'Failed' ? input.error : null,
    receivedAt: now
  };
  try {
    await callbackModel.create(callback);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await callbackModel.findOne({
      eventId: input.eventId,
      channel: input.channel,
      callbackId: input.callbackId
    });
    if (!existing) throw error;
    if (
      existing.attemptNumber !== input.attemptNumber ||
      existing.status !== input.status ||
      existing.providerMessageId !== (input.providerMessageId || null) ||
      (input.deliveredAt && String(existing.deliveredAt || '') !== String(input.deliveredAt)) ||
      existing.error !== (input.status === 'Failed' ? input.error : null)
    ) {
      throw new HttpError(409, 'Callback ID was already used with different delivery data.');
    }
    if (input.status === 'Delivered' && !input.deliveredAt) {
      input.deliveredAt = existing.deliveredAt || now;
    }
  }

  const update = callbackUpdate(input, now);
  await eventModel.updateOne(update.filter, update.update, { arrayFilters: update.arrayFilters });
  await eventModel.updateOne(
    { eventId: input.eventId, deliveries: { $elemMatch: { channel: input.channel, firstAttemptAt: null } } },
    { $set: { 'deliveries.$[delivery].firstAttemptAt': now } },
    { arrayFilters: [{ 'delivery.channel': input.channel, 'delivery.firstAttemptAt': null }] }
  );
  return eventModel.findOne({ eventId: input.eventId });
}

export async function markInAppDelivery(eventId, providerMessageId, { model = IntegrationEvent } = {}) {
  const now = new Date();
  await model.updateOne(
    {
      eventId,
      deliveries: { $elemMatch: { channel: 'InApp', status: { $ne: 'Delivered' } } }
    },
    {
      $set: {
        'deliveries.$[delivery].status': 'Delivered',
        'deliveries.$[delivery].providerMessageId': String(providerMessageId || ''),
        'deliveries.$[delivery].firstAttemptAt': now,
        'deliveries.$[delivery].lastAttemptAt': now,
        'deliveries.$[delivery].deliveredAt': now,
        'deliveries.$[delivery].lastError': null
      },
      $max: { 'deliveries.$[delivery].retryCount': 1 }
    },
    {
      arrayFilters: [{ 'delivery.channel': 'InApp', 'delivery.status': { $ne: 'Delivered' } }]
    }
  );
  return model.findOne({ eventId });
}
