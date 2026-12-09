import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDispatchFailure,
  claimNextEvent,
  dispatchOneIntegrationEvent,
  finalizeEventClaim,
  integrationSignature,
  retryAt
} from './integrationDispatcher.js';

function event({
  id,
  aggregateId,
  occurredAt = new Date('2026-12-10T00:00:00.000Z'),
  dispatchStatus = 'Pending',
  nextAttemptAt = new Date('2026-12-10T00:00:00.000Z'),
  lockedUntil = null,
  leaseToken = null,
  attemptCount = 0
}) {
  return {
    _id: id,
    eventId: id,
    aggregateType: 'Application',
    aggregateId,
    occurredAt,
    createdAt: occurredAt,
    dispatchStatus,
    nextAttemptAt,
    lockedUntil,
    leaseToken,
    attemptCount
  };
}

function createRepository(events) {
  return {
    async findCandidates(now, excludedAggregates = []) {
      return events
        .filter((item) => !excludedAggregates.some((aggregate) =>
          aggregate.aggregateType === item.aggregateType &&
          String(aggregate.aggregateId) === String(item.aggregateId)
        ))
        .filter((item) =>
          item.nextAttemptAt <= now &&
          (
            item.dispatchStatus === 'Pending' ||
            (item.dispatchStatus === 'Processing' && item.lockedUntil <= now)
          )
        )
        .sort((left, right) =>
          left.occurredAt - right.occurredAt || left._id.localeCompare(right._id)
        )
        .slice(0, 250);
    },
    async hasEarlierUnresolved(candidate) {
      return events.some((item) =>
        item.aggregateType === candidate.aggregateType &&
        String(item.aggregateId) === String(candidate.aggregateId) &&
        (
          item.occurredAt < candidate.occurredAt ||
          (item.occurredAt.getTime() === candidate.occurredAt.getTime() && item._id < candidate._id)
        ) &&
        !['WebhookAccepted', 'Failed'].includes(item.dispatchStatus)
      );
    },
    async claim(candidate, leaseToken, now, lockMs) {
      const current = events.find((item) => item._id === candidate._id);
      if (!current || !(
        current.dispatchStatus === 'Pending' ||
        (current.dispatchStatus === 'Processing' && current.lockedUntil <= now)
      )) return null;
      current.dispatchStatus = 'Processing';
      current.leaseToken = leaseToken;
      current.lockedUntil = new Date(now.getTime() + lockMs);
      current.attemptCount += 1;
      return { ...current };
    },
    async finalize(claim, outcome, finishedAt) {
      const current = events.find((item) => item._id === claim._id);
      if (
        !current ||
        current.dispatchStatus !== 'Processing' ||
        current.leaseToken !== claim.leaseToken ||
        current.lockedUntil <= finishedAt
      ) return false;
      Object.assign(current, outcome.set);
      current.leaseToken = null;
      current.lockedUntil = null;
      return true;
    }
  };
}

test('failed webhook dispatch schedules bounded exponential retries', () => {
  const now = new Date('2026-12-10T00:00:00.000Z');
  const failed = { attemptCount: 3, dispatchStatus: 'Processing', lockedUntil: new Date(), lastError: null };
  applyDispatchFailure(failed, new Error('n8n unavailable'), now);
  assert.equal(failed.dispatchStatus, 'Pending');
  assert.equal(failed.nextAttemptAt.getTime(), now.getTime() + 4000);
  assert.equal(failed.lockedUntil, null);
  assert.equal(failed.leaseToken, null);
  assert.equal(failed.lastError, 'n8n unavailable');

  failed.attemptCount = 8;
  applyDispatchFailure(failed, new Error('still unavailable'), now);
  assert.equal(failed.dispatchStatus, 'Failed');
});

test('webhook requests can be authenticated with an HMAC signature', () => {
  const body = '{"eventId":"test"}';
  assert.equal(integrationSignature('integration-secret', '12345', body).length, 64);
  assert.notEqual(
    integrationSignature('integration-secret', '12345', body),
    integrationSignature('wrong-secret', '12345', body)
  );
});

test('two workers cannot claim the same event lease', async () => {
  const pending = event({ id: 'event-1', aggregateId: 'application-1' });
  const repository = createRepository([pending]);
  const now = new Date('2026-12-10T00:00:01.000Z');
  const claims = await Promise.all([
    claimNextEvent(repository, { now }),
    claimNextEvent(repository, { now })
  ]);
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal(pending.attemptCount, 1);
  assert.ok(pending.leaseToken);
});

test('expired leases can be reclaimed and fence out the previous worker', async () => {
  const now = new Date('2026-12-10T00:00:30.000Z');
  const pending = event({
    id: 'event-1',
    aggregateId: 'application-1',
    dispatchStatus: 'Processing',
    lockedUntil: new Date(now.getTime() - 1),
    leaseToken: 'expired-lease'
  });
  const repository = createRepository([pending]);
  const staleClaim = { ...pending, leaseToken: 'expired-lease' };
  const newerClaim = await claimNextEvent(repository, { now });
  assert.ok(newerClaim);
  assert.notEqual(newerClaim.leaseToken, staleClaim.leaseToken);

  const staleFinalized = await finalizeEventClaim(
    repository,
    staleClaim,
    { set: { dispatchStatus: 'WebhookAccepted' } },
    new Date(now.getTime() + 1)
  );
  assert.equal(staleFinalized, false);
  assert.equal(pending.dispatchStatus, 'Processing');
  assert.equal(pending.leaseToken, newerClaim.leaseToken);
});

test('expired processing event is recovered with a fresh fencing token', async () => {
  const now = new Date('2026-12-10T00:00:30.000Z');
  const expired = event({
    id: 'event-expired',
    aggregateId: 'application-expired',
    dispatchStatus: 'Processing',
    lockedUntil: new Date(now.getTime() - 1000),
    leaseToken: 'old-token'
  });
  const claim = await claimNextEvent(createRepository([expired]), { now });
  assert.ok(claim);
  assert.equal(claim.leaseToken === 'old-token', false);
  assert.equal(expired.attemptCount, 1);
});

test('retrying aggregate event blocks later event without blocking unrelated aggregates', async () => {
  const now = new Date('2026-12-10T00:00:30.000Z');
  const earlierRetry = event({
    id: 'event-1',
    aggregateId: 'application-1',
    nextAttemptAt: new Date(now.getTime() + 60_000)
  });
  const laterSameAggregate = event({
    id: 'event-2',
    aggregateId: 'application-1',
    occurredAt: new Date('2026-12-10T00:00:01.000Z')
  });
  const otherAggregate = event({
    id: 'event-3',
    aggregateId: 'application-2',
    occurredAt: new Date('2026-12-10T00:00:02.000Z')
  });
  const repository = createRepository([earlierRetry, laterSameAggregate, otherAggregate]);
  const claim = await claimNextEvent(repository, { now });
  assert.equal(claim._id, 'event-3');
  assert.equal(laterSameAggregate.dispatchStatus, 'Pending');
});

test('successful n8n response only marks the outbox event WebhookAccepted', async () => {
  const pending = event({ id: 'event-1', aggregateId: 'application-1' });
  pending.eventType = 'application.approved';
  pending.payload = { applicationCode: 'NKM-TEST-1' };
  pending.deliveries = [{ channel: 'WhatsApp', status: 'Pending' }];
  const repository = createRepository([pending]);
  const bodyCapture = {};
  const dispatched = await dispatchOneIntegrationEvent({
    webhookUrl: 'https://n8n.example.test/webhook',
    secret: 'integration-secret',
    repository,
    now: new Date('2026-12-10T00:00:01.000Z'),
    fetchImpl: async (_url, request) => {
      bodyCapture.body = request.body;
      bodyCapture.signature = request.headers['X-Integration-Signature'];
      bodyCapture.timestamp = request.headers['X-Integration-Timestamp'];
      return { ok: true, status: 200 };
    }
  });
  assert.equal(dispatched, true);
  assert.equal(pending.dispatchStatus, 'WebhookAccepted');
  assert.equal(pending.deliveries[0].status, 'Pending');
  assert.equal(bodyCapture.signature, integrationSignature(
    'integration-secret',
    bodyCapture.timestamp,
    bodyCapture.body
  ));
});
