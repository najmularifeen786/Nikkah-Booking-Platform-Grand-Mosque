import { randomUUID, createHmac } from 'node:crypto';
import { env } from '../config/env.js';
import { IntegrationEvent } from '../models/Integration.js';

const LOCK_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 8;
const BATCH_SIZE = 25;
const CANDIDATE_LIMIT = 250;
const TERMINAL_DISPATCH_STATES = ['WebhookAccepted', 'Failed'];

export function integrationSignature(secret, timestamp, body) {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

export function retryAt(attemptCount, now = new Date()) {
  const delayMs = Math.min(60_000, 1000 * (2 ** Math.max(0, attemptCount - 1)));
  return new Date(now.getTime() + delayMs);
}

export function applyDispatchFailure(event, error, now = new Date()) {
  event.dispatchStatus = event.attemptCount >= MAX_ATTEMPTS ? 'Failed' : 'Pending';
  event.nextAttemptAt = retryAt(event.attemptCount, now);
  event.lockedUntil = null;
  event.leaseToken = null;
  event.lastError = String(error?.message || error).slice(0, 500);
}

export function webhookBody(event) {
  return JSON.stringify({
    eventId: event.eventId,
    eventType: event.eventType,
    occurredAt: event.occurredAt,
    aggregate: {
      type: event.aggregateType,
      id: String(event.aggregateId)
    },
    payload: event.payload
  });
}

export async function claimNextEvent(repository, { now = new Date(), lockMs = LOCK_MS } = {}) {
  const excludedAggregates = new Map();
  while (true) {
    const candidates = await repository.findCandidates(now, [...excludedAggregates.values()]);
    if (!candidates.length) return null;
    for (const candidate of candidates) {
      const aggregateKey = `${candidate.aggregateType}:${candidate.aggregateId}`;
      if (await repository.hasEarlierUnresolved(candidate)) {
        excludedAggregates.set(aggregateKey, {
          aggregateType: candidate.aggregateType,
          aggregateId: candidate.aggregateId
        });
        continue;
      }
      const leaseToken = randomUUID();
      const claimed = await repository.claim(candidate, leaseToken, now, lockMs);
      if (claimed) return claimed;
      excludedAggregates.set(aggregateKey, {
        aggregateType: candidate.aggregateType,
        aggregateId: candidate.aggregateId
      });
    }
  }
}

export async function finalizeEventClaim(repository, claim, outcome, finishedAt = new Date()) {
  return repository.finalize(claim, outcome, finishedAt);
}

function createMongoRepository() {
  return {
    findCandidates(now, excludedAggregates) {
      const filter = {
        nextAttemptAt: { $lte: now },
        $or: [
          { dispatchStatus: 'Pending' },
          { dispatchStatus: 'Processing', lockedUntil: { $lte: now } }
        ]
      };
      if (excludedAggregates.length) {
        filter.$nor = excludedAggregates.map(({ aggregateType, aggregateId }) => ({
          aggregateType,
          aggregateId
        }));
      }
      return IntegrationEvent.find(filter)
        .sort({ occurredAt: 1, _id: 1 })
        .limit(CANDIDATE_LIMIT)
        .lean();
    },
    async hasEarlierUnresolved(candidate) {
      const earlier = {
        $or: [
          { occurredAt: { $lt: candidate.occurredAt } },
          { occurredAt: candidate.occurredAt, _id: { $lt: candidate._id } }
        ]
      };
      return Boolean(await IntegrationEvent.exists({
        aggregateType: candidate.aggregateType,
        aggregateId: candidate.aggregateId,
        ...earlier,
        dispatchStatus: { $nin: TERMINAL_DISPATCH_STATES }
      }));
    },
    claim(candidate, leaseToken, now, lockMs) {
      return IntegrationEvent.findOneAndUpdate(
        {
          _id: candidate._id,
          nextAttemptAt: { $lte: now },
          $or: [
            { dispatchStatus: 'Pending' },
            { dispatchStatus: 'Processing', lockedUntil: { $lte: now } }
          ]
        },
        {
          $set: {
            dispatchStatus: 'Processing',
            leaseToken,
            lockedUntil: new Date(now.getTime() + lockMs)
          },
          $inc: { attemptCount: 1 }
        },
        { new: true }
      ).lean();
    },
    async finalize(claim, outcome, finishedAt) {
      const result = await IntegrationEvent.updateOne(
        {
          _id: claim._id,
          dispatchStatus: 'Processing',
          leaseToken: claim.leaseToken,
          lockedUntil: { $gt: finishedAt }
        },
        {
          $set: outcome.set,
          $unset: { leaseToken: 1, lockedUntil: 1 }
        }
      );
      return result.matchedCount === 1;
    }
  };
}

export async function dispatchOneIntegrationEvent({
  webhookUrl = env.n8nWebhookUrl,
  secret = env.n8nIntegrationSecret,
  fetchImpl = fetch,
  repository = createMongoRepository(),
  now = new Date()
} = {}) {
  if (!webhookUrl || !secret) return false;
  const event = await claimNextEvent(repository, { now });
  if (!event) return false;

  let dispatchError = null;
  try {
    const body = webhookBody(event);
    const timestamp = String(Math.floor(now.getTime() / 1000));
    const response = await fetchImpl(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': event.eventId,
        'X-Integration-Timestamp': timestamp,
        'X-Integration-Signature': integrationSignature(secret, timestamp, body)
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (!response.ok) throw new Error(`n8n returned HTTP ${response.status}.`);
  } catch (error) {
    dispatchError = error;
  }

  const finishedAt = new Date();
  const outcome = dispatchError
    ? (() => {
        const failed = { ...event };
        applyDispatchFailure(failed, dispatchError, finishedAt);
        return {
          set: {
            dispatchStatus: failed.dispatchStatus,
            nextAttemptAt: failed.nextAttemptAt,
            lastError: failed.lastError
          }
        };
      })()
    : {
        set: {
          dispatchStatus: 'WebhookAccepted',
          dispatchedAt: finishedAt,
          lastError: null
        }
      };
  await finalizeEventClaim(repository, event, outcome, finishedAt);
  return true;
}

export async function dispatchPendingIntegrationEvents() {
  for (let index = 0; index < BATCH_SIZE; index += 1) {
    const dispatched = await dispatchOneIntegrationEvent();
    if (!dispatched) break;
  }
}
