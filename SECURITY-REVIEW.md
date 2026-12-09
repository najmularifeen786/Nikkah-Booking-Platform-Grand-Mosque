# Phase 2 Integration Security and Reliability Review

**Review date:** 2026-12-10  
**Scope:** Read-only review of the Phase 2 MongoDB outbox, n8n webhook authentication, delivery callbacks, notification linking, and event-producing routes. No files were edited during the audit, and no MongoDB connection or live data access was performed.

## Summary

No Critical or High security findings were identified. Three Low-severity reliability/data-integrity issues need to be fixed or explicitly accepted before treating delivery as lossless and ordered.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | ⚪ LOW | `server/src/routes/bookingRoutes.js`; `adminWorkflowRoutes.js`; `phase5Routes.js`; `publicCommunicationRoutes.js` | 121-160; 252-290, 296-324, 418-457, 489-526, 543-584; 250-279, 297-316, 473-520; 67-81 | Business updates and outbox inserts are separate writes; a crash between them can leave a committed change without an event. | 9/10 |
| 2 | ⚪ LOW | `server/src/services/integrationDispatcher.js` | 46-58, 82-90 | Lease claims lack fencing; a paused worker can overlap with a reclaimed lease, and a later event may overtake an earlier event retry. | 8/10 |
| 3 | ⚪ LOW | `server/src/services/integrationService.js`; `server/src/routes/integrationRoutes.js` | 76-97; 20-33 | Callback updates use read-modify-save without ordering checks; concurrent or stale failure callbacks can overwrite newer delivery state. | 8/10 |

**Recommendation:** Do not rely on Phase 2 as a fully lossless, ordered delivery mechanism until these consistency gaps are addressed or explicitly accepted.

## Detailed findings

### 1. Business updates and event inserts are not atomic

The event-producing handlers update application, payment, document, certificate, or support-escalation data before calling `createIntegrationEvent`. If the process crashes or the event insert fails in between, the business change is committed but no integration event exists to retry.

Affected route ranges:

- `server/src/routes/bookingRoutes.js`: application submission and payment proof submission.
- `server/src/routes/adminWorkflowRoutes.js`: application approval/rejection, booking rescheduling, payment verification/rejection.
- `server/src/routes/phase5Routes.js`: document verification/rejection and certificate arrival/collection.
- `server/src/routes/publicCommunicationRoutes.js`: support handoff creation.

**Recommendation:** Prefer a MongoDB transaction only after confirming the deployed topology supports it. Otherwise, make the event intent durable atomically with the aggregate update, then have a reconciler promote that intent to the dispatchable outbox. Ensure recovery is idempotent.

### 2. Dispatcher lease claims are not fenced; event order is not guaranteed

`dispatchOneIntegrationEvent` claims an event with a `lockedUntil` lease, then saves the result without a lease token or conditional ownership check. If a worker pauses beyond the lease duration, another worker can reclaim and dispatch the event while the first worker is still active. The first worker can later overwrite the newer result.

The claim query also selects only events whose `nextAttemptAt` is due. A later event for the same aggregate can therefore be dispatched while an earlier event is waiting for retry.

**Recommendation:** Assign a unique lease/fencing token on each claim and require it when finalizing. Preserve per-aggregate ordering across retries, or include sequence data and require downstream ordering enforcement.

### 3. Delivery callbacks can race or arrive out of order

`recordIntegrationDelivery` reads an event, mutates its delivery subdocument, and saves it without an atomic conditional update or attempt sequence check. Concurrent callbacks can read the same old value and overwrite each other. A late failure can therefore replace a newer delivered result. The duplicate check retains only the most recent attempt ID, so a delayed duplicate of an older attempt is not always recognized.

**Recommendation:** Make delivery updates atomic and ordered by a persisted provider-attempt sequence or timestamp. Persist callback idempotency keys so any retry of a prior callback is safely ignored. Prevent stale failures from downgrading a successful delivery.

## Control review

### Webhook authentication and replay

- Express serializes the webhook envelope once in `webhookBody`, signs `timestamp + "." + body` with HMAC-SHA256, and sends that same body with the signature headers.
- The callback route requires a bearer token and `createN8nIntegrationAuth` uses `timingSafeEqual` after checking equal buffer lengths.
- Callback updates are limited to existing event IDs and the `WhatsApp` or `Email` channels. An authenticated caller can still update any existing event/channel pair, which is the intended integration authority.
- Outbound requests include a timestamp, but the n8n receiver/verifier is not present in this project, so signature validation and replay-window enforcement cannot be confirmed. The callback bearer request has no timestamp or nonce. Replayed callbacks are only partially suppressed by the latest-attempt-ID and delivered-state checks.
- No integration code was found returning or logging the integration secret or raw webhook payload. Dispatch errors record bounded error text; HTTP failures record only the response status.

### Idempotency and delivery status

- Event IDs and idempotency keys have unique MongoDB indexes. Duplicate event creation returns the matching existing event rather than creating a second event.
- In-app notifications linked to an event use a unique partial index on `sourceEventId`; duplicate attempts reuse the existing notification.
- The dispatcher uses an atomic MongoDB claim operation, but lacks lease fencing as described above. Expired `Processing` leases are eligible for recovery when `lockedUntil` has passed.
- `dispatchStatus: Dispatched` means the n8n webhook returned success; it does not mean a channel provider accepted or delivered a message. Channel delivery states are tracked separately.
- Delivery records contain channel, status, provider message ID, retry count, first/last attempt timestamps, delivered timestamp, and last error. There is no separate “provider accepted” state, so the callback contract must define whether `Delivered` means provider acceptance or final recipient delivery.
- A previously recorded `Delivered` status is protected from later failure updates in the normal sequential path, but the read-modify-save race can defeat that protection.
- The event model supports `ceremony.reminder_due`, but no producer or reminder schedule is configured.

### Sensitive data

The event service allowlists payload fields by event type. Inspected producer payloads contain application codes, schedule/slot fields, status/document state, or an escalation ID. They do not contain CNICs, phone numbers, email addresses, uploaded files, transaction references, payment proof content, escalation questions, or conversation summaries.

The aggregate ObjectId and escalation ID are references, not applicant contact details. Future integrations that need contact destinations should retrieve them through a separately authenticated, purpose-limited API rather than adding them to the webhook payload by default.

## Tests located and coverage gaps

Located tests:

- `server/src/models/Integration.test.js`: safe event creation, payload-field rejection, duplicate idempotency behavior, delivery-field updates, and unique-index declarations.
- `server/src/services/integrationDispatcher.test.js`: retry backoff/terminal status and HMAC signature output.
- `server/src/middleware/requireN8nIntegration.test.js`: bearer-token acceptance, invalid-token rejection, and unconfigured-secret behavior.

I found no tests for dispatcher lease races or recovery, same-aggregate ordering, callback races or stale callback ordering, callback-route authorization with a real request, replay windows, or business-write/outbox crash recovery. The event-creation test uses a mock model rather than MongoDB; no test connected to a database.

## Recommended fixes

1. Establish transaction support from deployment configuration, without assuming it. If unavailable, embed durable outbox intent in the same aggregate write and add an idempotent recovery/reconciliation worker.
2. Add lease fencing tokens and conditional event finalization; define per-aggregate ordering behavior across retries.
3. Make callback processing atomic and sequence-aware, with durable callback idempotency keys and no downgrade from a newer success.
4. Define the semantics of provider acceptance versus final delivery and persist those states separately if both are required.
5. Add race, lease-expiry, replay, callback-ordering, and failure-window tests using mocks or an isolated test database—never the live database.
6. Configure the n8n receiver to verify the HMAC over the exact raw body, enforce a short timestamp window, and deduplicate by event ID.
