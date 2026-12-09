import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { IntegrationEvent } from './Integration.js';
import {
  createIntegrationEvent,
  createIntegrationEventIntent,
  promoteIntegrationIntent,
  recordIntegrationDelivery
} from '../services/integrationService.js';

test('integration event persists a unique event id and safe aggregate payload', async () => {
  let created;
  const model = {
    async create(input) {
      created = input;
      return { ...input, eventId: '4e2b9916-d948-4db4-b4b2-6fe7a314c302' };
    },
    async findOne() {
      return null;
    }
  };
  const event = await createIntegrationEvent({
    eventType: 'application.submitted',
    idempotencyKey: 'application.submitted:application-1',
    aggregateType: 'Application',
    aggregateId: new mongoose.Types.ObjectId(),
    payload: { applicationCode: 'NKM-TEST-1', requestedDate: '2027-01-02' }
  }, { model });

  assert.equal(event.eventId, '4e2b9916-d948-4db4-b4b2-6fe7a314c302');
  assert.equal(created.deliveries.length, 3);
  assert.equal(created.payload.applicationCode, 'NKM-TEST-1');
  await assert.rejects(createIntegrationEvent({
      eventType: 'application.submitted',
      idempotencyKey: 'application.submitted:application-2',
      aggregateType: 'Application',
      aggregateId: new mongoose.Types.ObjectId(),
      payload: { cnic: '1234567890123' }
    }, { model }), /Unsupported integration payload field/);
});

test('duplicate integration event creation returns the original event', async () => {
  const stored = new Map();
  const model = {
    async create(input) {
      if (stored.has(input.idempotencyKey)) {
        const error = new Error('Duplicate key.');
        error.code = 11000;
        throw error;
      }
      const event = { ...input, eventId: 'a91f4d0a-2616-4091-b5e9-6d3d4a39a4fd' };
      stored.set(input.idempotencyKey, event);
      return event;
    },
    async findOne({ idempotencyKey }) {
      return stored.get(idempotencyKey) || null;
    }
  };
  const input = {
    eventType: 'application.approved',
    idempotencyKey: 'application.approved:application-1',
    aggregateType: 'Application',
    aggregateId: new mongoose.Types.ObjectId(),
    payload: { applicationCode: 'NKM-TEST-1' }
  };

  const first = await createIntegrationEvent(input, { model });
  const duplicate = await createIntegrationEvent(input, { model });
  assert.equal(duplicate.eventId, first.eventId);
  assert.equal(stored.size, 1);
});

function createDeliveryHarness() {
  const eventId = randomUUID();
  const callbackRecords = new Map();
  const event = {
    eventId,
    deliveries: [{
      channel: 'WhatsApp',
      status: 'Pending',
      retryCount: 0,
      lastAttemptNumber: 0,
      lastCallbackId: null,
      firstAttemptAt: null,
      lastAttemptAt: null,
      deliveredAt: null,
      providerMessageId: null,
      lastError: null
    }]
  };
  const eventModel = {
    async findOne() {
      return event;
    },
    async updateOne(filter, update) {
      const delivery = event.deliveries.find((item) => item.channel === filter.deliveries?.$elemMatch?.channel);
      if (!delivery) return { matchedCount: 0 };
      const criteria = filter.deliveries.$elemMatch;
      if (!matchesDelivery(delivery, criteria)) return { matchedCount: 0 };
      for (const [path, value] of Object.entries(update.$set || {})) {
        const key = path.split('.').pop();
        delivery[key] = value;
      }
      for (const [path, value] of Object.entries(update.$max || {})) {
        const key = path.split('.').pop();
        delivery[key] = Math.max(delivery[key] || 0, value);
      }
      return { matchedCount: 1 };
    }
  };
  const callbackModel = {
    async create(input) {
      const key = `${input.eventId}:${input.channel}:${input.callbackId}`;
      if (callbackRecords.has(key)) {
        const error = new Error('Duplicate key.');
        error.code = 11000;
        throw error;
      }
      callbackRecords.set(key, input);
      return input;
    },
    async findOne({ eventId: id, channel, callbackId }) {
      return callbackRecords.get(`${id}:${channel}:${callbackId}`) || null;
    }
  };
  return { event, eventId, eventModel, callbackModel, callbackRecords };
}

function matchesDelivery(delivery, criteria) {
  if (criteria.status?.$ne && delivery.status === criteria.status.$ne) return false;
  if (criteria.$or) {
    return criteria.$or.some((condition) => {
      const attemptIsLess = condition.lastAttemptNumber?.$lt !== undefined &&
        delivery.lastAttemptNumber < condition.lastAttemptNumber.$lt;
      const sameAttempt = condition.lastAttemptNumber === delivery.lastAttemptNumber;
      const allowedStatuses = condition.status?.$in;
      return attemptIsLess || (sameAttempt && allowedStatuses?.includes(delivery.status));
    });
  }
  return true;
}

function callbackInput(harness, overrides = {}) {
  return {
    eventId: harness.eventId,
    channel: 'WhatsApp',
    status: 'ProviderAccepted',
    callbackId: randomUUID(),
    attemptNumber: 1,
    providerMessageId: 'provider-123',
    ...overrides
  };
}

test('provider acceptance is not mistaken for recipient delivery', async () => {
  const harness = createDeliveryHarness();
  const accepted = await recordIntegrationDelivery(
    callbackInput(harness),
    { eventModel: harness.eventModel, callbackModel: harness.callbackModel }
  );
  assert.equal(accepted.deliveries[0].status, 'ProviderAccepted');
  assert.equal(accepted.deliveries[0].deliveredAt, null);

  const deliveredAt = new Date('2026-12-10T00:00:00.000Z');
  const delivered = await recordIntegrationDelivery(
    callbackInput(harness, {
      status: 'Delivered',
      callbackId: randomUUID(),
      deliveredAt
    }),
    { eventModel: harness.eventModel, callbackModel: harness.callbackModel, now: deliveredAt }
  );
  assert.equal(delivered.deliveries[0].status, 'Delivered');
  assert.equal(delivered.deliveries[0].providerMessageId, 'provider-123');
  assert.equal(delivered.deliveries[0].retryCount, 0);
  assert.equal(delivered.deliveries[0].firstAttemptAt.getTime(), deliveredAt.getTime());
  assert.equal(delivered.deliveries[0].deliveredAt.getTime(), deliveredAt.getTime());
});

test('duplicate callback IDs are idempotent and conflicting reuse is rejected', async () => {
  const harness = createDeliveryHarness();
  const input = callbackInput(harness);
  await recordIntegrationDelivery(input, {
    eventModel: harness.eventModel,
    callbackModel: harness.callbackModel
  });
  await recordIntegrationDelivery(input, {
    eventModel: harness.eventModel,
    callbackModel: harness.callbackModel
  });
  assert.equal(harness.callbackRecords.size, 1);
  assert.equal(harness.event.deliveries[0].status, 'ProviderAccepted');
  await assert.rejects(recordIntegrationDelivery(
    { ...input, status: 'Failed', error: 'TEMPORARY_FAILURE' },
    { eventModel: harness.eventModel, callbackModel: harness.callbackModel }
  ), { status: 409 });
});

test('concurrent success and failure callbacks cannot downgrade delivery', async () => {
  const harness = createDeliveryHarness();
  const success = callbackInput(harness, { status: 'Delivered', deliveredAt: new Date() });
  const failure = callbackInput(harness, { status: 'Failed', error: 'TEMPORARY_FAILURE' });
  await Promise.all([
    recordIntegrationDelivery(success, {
      eventModel: harness.eventModel,
      callbackModel: harness.callbackModel
    }),
    recordIntegrationDelivery(failure, {
      eventModel: harness.eventModel,
      callbackModel: harness.callbackModel
    })
  ]);
  assert.equal(harness.event.deliveries[0].status, 'Delivered');
});

test('a late failure from an older attempt cannot downgrade a delivered message', async () => {
  const harness = createDeliveryHarness();
  await recordIntegrationDelivery(callbackInput(harness, {
    status: 'Delivered',
    attemptNumber: 2,
    deliveredAt: new Date()
  }), { eventModel: harness.eventModel, callbackModel: harness.callbackModel });
  const result = await recordIntegrationDelivery(callbackInput(harness, {
    status: 'Failed',
    attemptNumber: 1,
    error: 'TEMPORARY_FAILURE'
  }), { eventModel: harness.eventModel, callbackModel: harness.callbackModel });
  assert.equal(result.deliveries[0].status, 'Delivered');
  assert.equal(result.deliveries[0].lastAttemptNumber, 2);
  assert.equal(result.deliveries[0].retryCount, 1);
});

test('recovery retries event and notification promotion after a simulated partial failure', async () => {
  const intentInput = createIntegrationEventIntent({
    eventType: 'application.approved',
    idempotencyKey: 'application.approved:application-recovery',
    aggregateType: 'Application',
    aggregateId: new mongoose.Types.ObjectId(),
    payload: { applicationCode: 'NKM-TEST-RECOVERY' },
    notification: {
      user: new mongoose.Types.ObjectId(),
      application: new mongoose.Types.ObjectId(),
      eventType: 'application.approved',
      title: 'Application approved',
      message: 'Your application was approved.'
    }
  });
  const intent = { ...intentInput, toObject: () => ({ ...intentInput }) };
  const source = { _id: intentInput.aggregateId, pendingIntegrationEvents: [intent] };
  let removeIntentFails = true;
  const sourceModel = {
    findOne() {
      return { select: async () => source };
    },
    async exists() {
      return false;
    },
    async updateOne() {
      if (removeIntentFails) {
        removeIntentFails = false;
        throw new Error('Simulated process interruption before intent removal.');
      }
      source.pendingIntegrationEvents = [];
    }
  };
  const eventRecords = new Map();
  const eventModel = {
    async create(input) {
      if (eventRecords.has(input.idempotencyKey)) {
        const error = new Error('Duplicate key.');
        error.code = 11000;
        throw error;
      }
      const event = {
        ...input,
        eventId: randomUUID(),
        deliveries: input.deliveries
      };
      eventRecords.set(input.idempotencyKey, event);
      return event;
    },
    async findOne(query) {
      return query.idempotencyKey
        ? eventRecords.get(query.idempotencyKey) || null
        : [...eventRecords.values()].find((item) => item.eventId === query.eventId) || null;
    },
    async updateOne(query, update) {
      const event = [...eventRecords.values()].find((item) => item.eventId === query.eventId);
      const delivery = event?.deliveries.find((item) => item.channel === 'InApp');
      if (delivery && delivery.status !== 'Delivered') {
        delivery.status = 'Delivered';
        delivery.providerMessageId = update.$set['deliveries.$[delivery].providerMessageId'];
      }
    }
  };
  const notifications = new Map();
  const notificationModel = {
    async create(input) {
      if (notifications.has(input.sourceEventId)) {
        const error = new Error('Duplicate key.');
        error.code = 11000;
        throw error;
      }
      const notification = { ...input, _id: randomUUID() };
      notifications.set(input.sourceEventId, notification);
      return notification;
    },
    async findOne({ sourceEventId }) {
      return notifications.get(sourceEventId) || null;
    }
  };
  const options = {
    sourceModel,
    aggregateId: source._id,
    intentId: intent.intentId,
    eventModel,
    notificationModel,
    bookingModel: { exists: async () => true },
    sourceModels: [sourceModel]
  };

  await assert.rejects(promoteIntegrationIntent(options), /Simulated process interruption/);
  assert.equal(eventRecords.size, 1);
  assert.equal(notifications.size, 1);
  await promoteIntegrationIntent(options);
  assert.equal(eventRecords.size, 1);
  assert.equal(notifications.size, 1);
  assert.equal(source.pendingIntegrationEvents.length, 0);
});

test('integration event schema enforces unique event and idempotency identifiers', () => {
  const uniqueFields = IntegrationEvent.schema.indexes()
    .filter(([, options]) => options.unique)
    .map(([fields]) => Object.keys(fields)[0]);
  assert.ok(uniqueFields.includes('eventId'));
  assert.ok(uniqueFields.includes('idempotencyKey'));
});
