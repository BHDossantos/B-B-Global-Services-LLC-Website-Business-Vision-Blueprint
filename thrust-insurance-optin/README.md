# Thrust Insurance — SMS opt-in site

A small, self-contained site whose only job is to satisfy carrier (Twilio
toll-free / A2P) SMS verification for the **Thrust Insurance** messaging
program, and to capture insurance quote requests.

It is deliberately **separate from the B&B Global Services site**. The texts you
send are branded Thrust Insurance and come from `b@dossantosinsurance.org`, so
the opt-in page, privacy policy, and messaging terms must carry the same brand
and live on the same domain. A reviewer who sees one brand in the message and a
different one on the website rejects the campaign — that mismatch is the single
most common rejection reason.

## What's here

| File | Purpose |
|---|---|
| `index.html` | Quote request form: Name, Email, Phone (all required) + the carrier-verified consent disclosure directly above the submit button, with Privacy and Terms links below. |
| `privacy.html` | Privacy policy, including the SMS/Text Messaging section carriers check for verbatim. |
| `terms.html` | Terms & conditions, including Messaging Terms (message types, frequency, rates, STOP/HELP, carrier non-liability). |
| `contractors.html` | Contractor quote form: trade, state, cover needed, crew size, revenue band, subcontractors, renewal date and "certificate of insurance needed by", with the same consent disclosure above the submit button. Posts to the same `api/quote.js`. |
| `api/quote.js` | Serverless function: emails each submission to you via Resend and records the consent text + timestamp as proof of express written consent. |

No build step and no dependencies. Vercel serves the HTML statically and runs
`api/quote.js` as a function automatically.

## Still open: legal entity and postal address

The pages say only "Thrust Insurance" for now. The `LEGAL_ENTITY_TBD` and
`POSTAL_ADDRESS_TBD` placeholders were removed on 1 Dec 2026 so nothing reads
"TBD" in public. No licence, registration or appointment record has verified
which entity stands behind Thrust Insurance, so none is named.

Once it is verified, add the entity to the footer and the opening lines of
`privacy.html` and `terms.html`, and the business mailing address to the footer
and both Contact sections. The options are:

- Thrust Insurance as a trade name (DBA) of B&B Global Services LLC.
- Thrust Insurance as its own registered company.
- Bruno Dossantos as a licensed agent appointed with another agency, named in full.

Whatever is chosen must match what is registered with Twilio. CAN-SPAM requires
a physical postal address in commercial email, so add the address before any
marketing email goes out under this brand.

## Deploy

1. Push this directory to its own Git repository (recommended), or keep it as a
   subdirectory and point a second Vercel project at it.
2. In Vercel: **Add New Project** → import the repo. If it is a subdirectory, set
   **Root Directory** to `thrust-insurance-optin`.
3. Add the environment variables below.
4. Add the domain `dossantosinsurance.org` (or a subdomain such as
   `quote.dossantosinsurance.org`) under the project's **Domains**.

### Environment variables

| Name | Value |
|---|---|
| `RESEND_API_KEY` | Your existing Resend key. |
| `QUOTE_TO_EMAIL` | Where leads land, e.g. your own inbox. Never rendered on the site. |
| `QUOTE_FROM_EMAIL` | `Thrust Insurance <b@dossantosinsurance.org>` — this domain is already verified in Resend, so it sends immediately. |

## Give Twilio these URLs

- Opt-in form: `https://dossantosinsurance.org/`
- Privacy policy: `https://dossantosinsurance.org/privacy.html`
- Terms: `https://dossantosinsurance.org/terms.html`

Keep your registered sample messages consistent with what you actually send:
identify Thrust Insurance, reference the recipient's insurance quote request, and
include STOP/HELP. Sample text that does not match real sends is the second most
common rejection reason after a website mismatch.

## Moving it to its own repo

It lives in the B&B repository only because that was the one place I could
durably commit it. It is a different business and should get its own repository
when convenient — nothing here imports from the B&B site, so moving the folder is
all it takes.
