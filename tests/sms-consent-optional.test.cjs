// Twilio error 30923: texting consent can't be required to submit a form.
// Each form must offer a separate, unticked SMS checkbox and only send
// smsConsent: true when it is ticked.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

for (const file of ["components/QuoteForm.tsx", "components/ContactForm.tsx",
                    "thrust-insurance-optin/index.html", "thrust-insurance-optin/contractors.html"]) {
  test(`${file}: SMS consent is an optional, unticked checkbox`, () => {
    const src = read(file);
    assert.match(src, /type="checkbox"[^>]*name="sms_consent"|name="sms_consent"[^>]*type="checkbox"|type="checkbox" id="sms-consent" name="sms_consent"/);
    assert.doesNotMatch(src, /name="sms_consent"[^>]*\b(checked|required)\b/);
    assert.doesNotMatch(src, /smsConsent: true/);
    assert.doesNotMatch(src, /By providing your phone number and submitting this form, you agree/);
  });
}

for (const lang of ["en", "es", "it", "pt"]) {
  test(`messages.${lang}: consent wording is opt-in, not tied to submitting`, () => {
    const src = read(`lib/i18n/messages/${lang}.ts`);
    assert.match(src, /smsConsent:\s*\n\s*"(Optional|Opcional|Facoltativo)/);
  });
}
