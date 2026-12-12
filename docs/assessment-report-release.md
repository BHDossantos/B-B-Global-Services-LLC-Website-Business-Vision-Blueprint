# Technology Health Check report: staged release checks

The assessment now shows one finding in the browser and requests only email, company name, 90-day intent, and a phone number if a callback is requested. Results are calculated again on the server from all eight answers. A durable CRM intake receipt is required before showing the complete assessment or contacting the visitor. An operator notification and a private plain-text report email are separate provider operations. A Resend ID means accepted for delivery, not delivered to the recipient. The page does not claim otherwise.

## Required configuration and validation before release

- Set `ASSESSMENT_CRM_WEBHOOK_URL` and `ASSESSMENT_CRM_WEBHOOK_TOKEN` to a dedicated HTTPS receiver under B&B control. Do not use a general-contact or marketing automation. Verify current data retention, permissions, and an explicit no-text/no-newsletter path with the account owner.
- The receiver must persist one lead per `Idempotency-Key`, return the same success receipt on retries, and return `{ "accepted": true, "receiptId": "..." }` only after it commits the lead. A generic successful HTTP response is insufficient. Save only the fields supplied by this endpoint. Trigger a human callback only when `callbackRequested` is true. Never trigger SMS or a subscription.
- Set `ASSESSMENT_FROM_EMAIL` to the approved, verified Resend sender; `RESEND_API_KEY` is required. Set `ASSESSMENT_LEADS_TO_EMAIL` to the appropriate monitored inbox. If the dedicated email addresses are omitted, the endpoint uses the existing approved contact sender/recipient variables. Verify provider acceptance and test-inbox arrival separately, with approved test records only. Resend's idempotency window is 24 hours.
- Configure abuse protection/rate limits for the public report endpoint at the hosting edge and verify proxy/origin behavior. The code bounds the request, rejects browser cross-origin submissions, and uses a honeypot; these are not a substitute for edge abuse protection.
- Check the privacy policy reflects this use, confirm pricing boundaries and intent copy, and complete the consent/CRM regression checklist. Preserve the current quote/contact SMS handling as a separate change.
- For this PR, use only the synthetic tests with stubbed HTTPS transports. Do not create actual leads, send real emails, or configure production keys from the test.

If the CRM receiver is unavailable or unconfirmed, the report remains gated and no email is sent. After a verified capture, the report can be viewed even if its email copy is not confirmed; the visitor can explicitly retry. Repeating identical data uses the same route-specific idempotency keys and the CRM receiver must enforce them.
