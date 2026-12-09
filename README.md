# Nikah Booking & Management System

## Phases 3–6: API, booking, communications, and Nikah-day operations

The app is split into a React/Vite client (`client/`) and an Express API (`server/`). MongoDB stores accounts, sessions, booking, payment, scheduling, identity document, ceremony, certificate, and audit records.

The API currently implements:

- MongoDB connection and health check at `GET /api/v1/health`
- Applicant registration, email/mobile login, session lookup, and logout at `/api/v1/auth`
- Mongo-backed, expiring sessions in an HttpOnly cookie
- Role assignment on the server (public registration can only create `Applicant` accounts)
- A one-time Admin bootstrap script
- Public booking policy endpoint (`/api/v1/public/booking-policy`) so applicants see the current fee and limits
- Admin schedule, closure, and fee configuration at `/api/v1/admin`
- Asia/Karachi slot availability using configured weekly hours, 30-minute slots, and the 15-calendar-day advance rule
- Application submission with server-side validation, fee snapshot, 24-hour slot hold, and a unique active-slot database index
- Application review, correction requests/resubmission, rejection, cancellation, and mosque-initiated rescheduling
- 48-hour post-approval payment deadline, private payment-proof uploads, manual verification/rejection, expiry, and PDF receipts
- Private upload and review of the eight CNIC document slots, including separate front/back files and mandatory rejection reasons
- Nikah-day roster, arrival/conducted/no-show recording, and private certificate upload, delivery, and applicant download
- Mongo-backed in-app notifications for application, payment, document, ceremony, and certificate events, with read/unread tracking
- Admin-managed approved FAQ entries in English, Urdu, and Roman Urdu, used by public FAQs and a constrained retrieval-only assistant
- Human support escalations saved for Admin follow-up, with status tracking and sensitive numeric data redaction in submitted conversation text
- A Mongo-backed integration outbox with idempotent application/payment/document/booking/support events, signed n8n webhook dispatch, and per-channel delivery tracking
- Encrypted applicant CNIC values; payment proof files are stored under private server storage and are not served as public static files
- Identity document and certificate files are stored privately alongside payment proofs and are only served through authenticated, ownership/role-checked endpoints

Document-slot relationships and any rule requiring both CNIC sides remain subject to mosque confirmation (O-01/O-02). The current form accepts one or both sides per slot for staff review and does not infer a mandatory-side policy.

## Requirements

- Node.js 20 or newer
- MongoDB 6 or newer, running locally or available through a private connection string

## Local setup

1. Copy `server/.env.example` to `server/.env`.
2. Set `MONGODB_URI` to your MongoDB connection string.
3. Generate a unique 32-byte PII key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` and set `PII_ENCRYPTION_KEY` in `server/.env`. Keep this secret out of source control and backups that are not access-controlled.
4. Install dependencies from the project root:

   ```sh
   npm install
   npm --prefix client install
   npm --prefix server install
   ```

5. Start both client and API with `npm run dev`. The client runs on port 5173 and the API on port 5000.
6. To create the initial Admin, set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_MOBILE`, and a unique `BOOTSTRAP_ADMIN_PASSWORD` (minimum 12 characters) in `server/.env`. `BOOTSTRAP_ADMIN_EMAIL` is optional. Run `npm --prefix server run seed:admin` once, then remove the bootstrap values.
7. Sign in as Admin and configure the mosque-approved weekly hours under **Admin → Schedule**. Operating hours intentionally start empty; the system does not assume mosque opening times. Add holidays or special closures there as needed.
8. Under **Admin → Chatbot KB & Escalations**, publish only mosque-approved answers. The public assistant answers from active entries in the detected language; if it cannot find a grounded match, it directs the user to human support instead of guessing.

Existing accounts with legacy administrative roles must be explicitly migrated to `Admin` before deployment. Back up the database and update only the role field for confirmed administrator accounts; this application does not migrate or alter existing accounts.

The client uses `client/.env.example` for its Vite configuration. Never place server secrets in a `VITE_` variable; Vite exposes those values in the browser bundle.

## Validation

Run API unit tests with `npm --prefix server test` and create a production client bundle with `npm run build`.

Notifications are currently in-app only. Email and WhatsApp dispatch are not enabled because no provider, credentials, or approved message templates have been configured. The constrained FAQ assistant does not send questions to an external LLM, so it requires no LLM credentials.

To enable outbound event delivery, configure `N8N_WEBHOOK_URL` and a private `N8N_INTEGRATION_SECRET` of at least 32 characters in `server/.env`. Express signs the exact webhook request body with HMAC-SHA256 and sends the event ID as the idempotency key. n8n delivery callbacks use `POST /api/v1/integrations/n8n/deliveries` with the same secret as a bearer token, a unique callback ID, and a one-based attempt number. Do not expose this secret in client-side configuration. Outbox events contain references and allowlisted status/date/slot fields only; they do not contain CNICs, uploaded files, payment proofs, or contact details.

Business updates append a hidden integration intent to the same aggregate document write; a retryable recovery job promotes those intents into the outbox using unique idempotency keys and source-event notification IDs. This protects the event from a crash after its owning aggregate write, but does not make writes across Application, Booking, Payment, and document collections transactional or repair a partially completed business workflow. Application submission waits for its Booking to exist before promotion; payment proof/review, rescheduling, document review, and related summary-state writes still span multiple documents and require operational reconciliation if interrupted between writes.

The dispatcher uses a unique expiring lease token to fence stale workers. It processes events for each aggregate in `occurredAt` order; an earlier event waiting for retry blocks later events for that aggregate, while other aggregates continue. The event's `dispatchStatus` tracks `Pending`/`Processing`, `WebhookAccepted`, or exhausted `Failed` webhook delivery. Separately, each channel's delivery status is `Pending`, `ProviderAccepted`, `Delivered`, `Failed`, or `Skipped`: a 2xx n8n response only marks `WebhookAccepted`; `ProviderAccepted` means the provider accepted a message; and `Delivered` requires a provider callback confirming recipient delivery. Callback IDs are unique per event/channel, attempt numbers are monotonic, and `retryCount` counts retries after the first attempt. Webhook delivery is at-least-once, so n8n consumers must deduplicate by event ID.

## Phase 7

Broader reporting, external notification-provider configuration, and deployment hardening remain future work.

## Policy note

The application preserves the open questions shown in the Phase 2 UI rather than making policy decisions. Cash payment remains disabled pending mosque confirmation (O-04). Configure only approved operating hours; unresolved policy details should not be inferred from this implementation. Exact Bride Side 2 relationship/witness requirements and whether both CNIC sides are mandatory remain subject to mosque confirmation (O-01/O-02).
