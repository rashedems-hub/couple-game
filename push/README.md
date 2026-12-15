# Push worker

Sends the app's push notifications through FCM. Runs on Cloudflare Workers (free plan).

- `POST /notify` with `{"type": "answered" | "nudge"}` and `Authorization: Bearer <Firebase ID token>`:
  tells the caller's linked partner that they answered today's question, or nudges them (once a day each).
- Cron, 21:00 to 22:50 Riyadh time: reminds linked users with a device token who haven't answered yet.
- `GET /health` reports whether the service account secret is set.

Deployed by the "Push worker" GitHub Actions workflow, which needs the repository secrets
`CLOUDFLARE_API_TOKEN` and `FIREBASE_SERVICE_ACCOUNT` (Firebase Admin SDK key JSON).
The free plan allows 50 outgoing requests per run, so each cron run sends a batch; on a paid
plan raise `SUBREQUEST_BUDGET` in `src/index.js`.

The workflow runs on every push that changes `push/` or the workflow file, and can be run by hand
once the workflow is on the default branch.
