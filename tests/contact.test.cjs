const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Execute the actual route with isolated environment and provider transports.
// No network, email, credentials or live data are used by this suite.
const source = fs.readFileSync('app/api/contact/route.ts', 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const rateLimitSource = ts.transpileModule(fs.readFileSync('lib/rateLimit.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

/** A fresh copy of the real rate limiter, so counters never leak between tests. */
function loadRateLimit() {
  const exports = {};
  vm.runInNewContext(rateLimitSource, { exports, Date, Map });
  return exports;
}

const valid = { name: 'Test Visitor', email: 'visitor@example.test', message: 'A private request' };
const emailEnv = { RESEND_API_KEY: 'test-key', CONTACT_FROM_EMAIL: 'from@example.test', CONTACT_TO_EMAIL: 'team@example.test' };

function route(env = {}, transport = async () => { throw Error('unexpected transport'); }) {
  const calls = [], logs = [];
  const exports = {};
  const rateLimit = loadRateLimit();
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === 'next/server') return require('next/server');
      if (name === '@/lib/siteConfig') return { siteConfig: { email: 'public@example.test', url: 'https://example.test' } };
      if (name === '@/lib/rateLimit') return rateLimit;
      if (name === '@/lib/smsConsentPhone') {
        const phoneExports = {};
        vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/smsConsentPhone.ts', 'utf8'), {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        }).outputText, { exports: phoneExports });
        return phoneExports;
      }
      if (/^@\/lib\/i18n\/messages\/(en|es|it|pt)$/.test(name)) {
        const catalogExports = {};
        const catalogSource = fs.readFileSync(name.replace('@/', '') + '.ts', 'utf8');
        vm.runInNewContext(ts.transpileModule(catalogSource, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        }).outputText, { exports: catalogExports });
        return catalogExports;
      }
      throw Error(`Unexpected import: ${name}`);
    },
    process: { env },
    AbortSignal,
    URL,
    console: { error: (...args) => logs.push(args), info: (...args) => logs.push(args) },
    fetch: async (url, options) => {
      calls.push({ url, options });
      return transport(url, options, calls.length);
    },
  });
  return {
    calls, logs,
    submit: (body = valid, headers = {}) => exports.POST(new Request('https://example.test/api/contact', {
      method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers },
    })),
  };
}

test('no destination returns 503 and never logs the lead or sends a false confirmation', async () => {
  const r = route();
  const response = await r.submit();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).ok, false);
  assert.equal(r.calls.length, 0);
  assert.ok(!JSON.stringify(r.logs).includes(valid.email));
  assert.ok(!JSON.stringify(r.logs).includes(valid.message));
});

test('auto-reply-only configuration cannot acknowledge intake', async () => {
  const r = route({ RESEND_API_KEY: 'test', CONTACT_FROM_EMAIL: 'from@example.test' }, async () => Response.json({ id: 'courtesy' }));
  assert.equal((await r.submit()).status, 503);
  assert.equal(r.calls.length, 0);
});

test('accepted team email permits acknowledgment, then a courtesy reply', async () => {
  const r = route(emailEnv, async () => Response.json({ id: 'accepted-message' }));
  assert.equal((await r.submit()).status, 200);
  assert.equal(r.calls.length, 2);
  assert.deepEqual(JSON.parse(r.calls[0].options.body).to, ['team@example.test']);
  assert.deepEqual(JSON.parse(r.calls[1].options.body).to, [valid.email]);
  assert.ok(r.calls.every(c => c.options.signal instanceof AbortSignal));
  assert.ok(r.calls.every(c => c.options.redirect === 'error'));
});

test('team email without a provider receipt is not acknowledged', async () => {
  const r = route(emailEnv, async () => Response.json({}));
  assert.equal((await r.submit()).status, 503);
  assert.equal(r.calls.length, 1);
});

test('provider failure cannot be rescued by an auto-reply or leak provider payloads', async () => {
  const r = route(emailEnv, async () => new Response(`secret-token ${valid.email}`, { status: 500 }));
  assert.equal((await r.submit()).status, 503);
  assert.equal(r.calls.length, 1);
  assert.ok(!JSON.stringify(r.logs).includes('secret-token'));
  assert.ok(!JSON.stringify(r.logs).includes(valid.email));
});

test('ambiguous transport failure is not retried and is not reported as accepted', async () => {
  let committed = 0;
  const r = route(emailEnv, async () => {
    committed++; // The provider may have stored it before the connection failed.
    throw new Error(`connection lost: ${valid.email}`);
  });
  const response = await r.submit();
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /before submitting again/);
  assert.equal(committed, 1);
  assert.ok(!JSON.stringify(r.logs).includes(valid.email));
});

test('CRM acceptance survives a failed team notification and courtesy reply', async () => {
  const r = route({ ...emailEnv, HUBSPOT_PORTAL_ID: 'test', HUBSPOT_FORM_GUID: 'form' }, async url => {
    if (url.includes('hsforms')) return Response.json({ inlineMessage: 'accepted' });
    throw Error('email unavailable');
  });
  assert.equal((await r.submit()).status, 200);
  assert.equal(r.calls.length, 3);
});

test('webhook requires a durable acceptance receipt, not just HTTP success', async () => {
  for (const body of [{}, { accepted: true }, { accepted: false, receiptId: 'a' }, { accepted: true, receiptId: ' ' }]) {
    const r = route({ CONTACT_WEBHOOK_URL: 'https://receiver.example.test' }, async () => Response.json(body));
    assert.equal((await r.submit()).status, 503);
  }
  const r = route({ CONTACT_WEBHOOK_URL: 'https://receiver.example.test' }, async () => Response.json({ accepted: true, receiptId: 'stored-123' }));
  assert.equal((await r.submit()).status, 200);
});

test('successful intake is preserved when only the courtesy reply fails', async () => {
  const r = route(emailEnv, async (_url, _options, attempt) => {
    if (attempt === 1) return Response.json({ id: 'stored' });
    throw Error('courtesy reply failed');
  });
  assert.equal((await r.submit()).status, 200);
  assert.equal(r.calls.length, 2);
});

test('invalid payloads fail without calling a provider', async () => {
  const r = route(emailEnv);
  for (const body of [null, [], 'text']) assert.equal((await r.submit(body)).status, 400);
  for (const body of [{ ...valid, name: 12 }, { ...valid, email: {} }, { ...valid, message: 'x'.repeat(5001) }, { ...valid, smsConsent: 'true' }]) {
    assert.equal((await r.submit(body)).status, 422);
  }
  assert.equal(r.calls.length, 0);
});

test('honeypot continues to return success without recording or sending', async () => {
  const r = route(emailEnv);
  assert.equal((await r.submit({ ...valid, company_website: 'bot' })).status, 200);
  assert.equal(r.calls.length, 0);
  assert.equal(r.logs.length, 0);
});


test('insecure or malformed webhook configuration never transmits lead data', async () => {
  for (const url of [
    'http://receiver.example.test', 'not a URL',
    'https://user:password@receiver.example.test', 'https://receiver.example.test/#secret',
    'file:///tmp/leads',
  ]) {
    const r = route({ CONTACT_WEBHOOK_URL: url });
    assert.equal((await r.submit()).status, 503);
    assert.equal(r.calls.length, 0);
    assert.ok(!JSON.stringify(r.logs).includes(url));
    assert.ok(!JSON.stringify(r.logs).includes(valid.email));
  }
});

test('authenticated webhook sends the optional credential only in the header', async () => {
  const r = route({
    CONTACT_WEBHOOK_URL: 'https://receiver.example.test/intake',
    CONTACT_WEBHOOK_TOKEN: 'test-private-token',
  }, async () => Response.json({ accepted: true, receiptId: 'persisted-1' }));
  assert.equal((await r.submit()).status, 200);
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].options.headers.Authorization, 'Bearer test-private-token');
  assert.ok(!r.calls[0].url.includes('test-private-token'));
  assert.ok(!r.calls[0].options.body.includes('test-private-token'));
  assert.ok(!JSON.stringify(r.logs).includes('test-private-token'));
});

test('webhook auth rejection fails closed without credential or payload logs', async () => {
  const r = route({
    CONTACT_WEBHOOK_URL: 'https://receiver.example.test/intake',
    CONTACT_WEBHOOK_TOKEN: 'test-private-token',
  }, async () => new Response('test-private-token', { status: 401 }));
  assert.equal((await r.submit()).status, 503);
  assert.equal(r.calls.length, 1);
  assert.ok(!JSON.stringify(r.logs).includes('test-private-token'));
});

test('invalid webhook cannot undo accepted team email', async () => {
  const r = route({ ...emailEnv, CONTACT_WEBHOOK_URL: 'http://receiver.example.test' },
    async () => Response.json({ id: 'stored' }));
  assert.equal((await r.submit()).status, 200);
  assert.equal(r.calls.length, 2);
  assert.ok(r.calls.every(c => c.url === 'https://api.resend.com/emails'));
});

test('repeated submissions from one IP are refused with 429 before any email is sent', async () => {
  const r = route(emailEnv, async () => Response.json({ id: 'accepted-message' }));
  const ip = { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' };
  for (let i = 0; i < 5; i++) assert.equal((await r.submit(valid, ip)).status, 200);
  const sentBefore = r.calls.length;
  const blocked = await r.submit(valid, ip);
  assert.equal(blocked.status, 429);
  assert.ok((await blocked.json()).error);
  assert.equal(r.calls.length, sentBefore, 'a refused request must not reach Resend');
  // A different visitor is unaffected.
  assert.equal((await r.submit(valid, { 'x-forwarded-for': '198.51.100.4' })).status, 200);
});

test('private contact recipient overrides legacy config only for contact lead notifications', async () => {
  const env = { ...emailEnv, CONTACT_PRIVATE_TO_EMAIL: 'private@example.test' };
  const contact = route(env, async () => Response.json({ id: 'accepted-message' }));
  assert.equal((await contact.submit()).status, 200);
  const team = JSON.parse(contact.calls[0].options.body);
  assert.deepEqual(team.to, ['private@example.test']);
  assert.equal(team.reply_to, valid.email);
  assert.equal(contact.calls.length, 1, 'private contact must not email the visitor');

  const assessment = route(env, async () => Response.json({ id: 'accepted-message' }));
  assert.equal((await assessment.submit({ ...valid, formType: 'technology-assessment' })).status, 200);
  assert.deepEqual(JSON.parse(assessment.calls[0].options.body).to, ['team@example.test']);
  assert.deepEqual(JSON.parse(assessment.calls[1].options.body).to, [valid.email]);
});

test('no SMS selection or incomplete proof remains clearly ineligible in email, CRM and webhook', async () => {
  const env = { ...emailEnv, HUBSPOT_PORTAL_ID: 'test', HUBSPOT_FORM_GUID: 'form', CONTACT_WEBHOOK_URL: 'https://receiver.example.test' };
  const variants = [
    { formType: 'insurance-quote', quoteType: 'Commercial', phone: '+16035550100' },
    { phone: '+16035550100', smsConsent: false, consentText: 'Unselected' },
    { phone: '+16035550100', smsConsent: true, consentText: '   ' },
    { smsConsent: true, consentText: 'No phone' },
  ];
  for (const variant of variants) {
    const r = route(env, async url => url.includes('hsforms') ? Response.json({ inlineMessage: 'accepted' }) :
      url.includes('receiver.example.test') ? Response.json({ accepted: true, receiptId: 'test' }) : Response.json({ id: 'accepted' }));
    assert.equal((await r.submit({ ...valid, ...variant })).status, 200);
    const email = JSON.parse(r.calls.find(c => c.url.includes('resend.com')).options.body);
    const crm = JSON.parse(r.calls.find(c => c.url.includes('hsforms')).options.body);
    const webhook = JSON.parse(r.calls.find(c => c.url.includes('receiver.example.test')).options.body);
    assert.match(email.html, /NOT GRANTED \/ INCOMPLETE — do not send SMS/);
    const message = crm.fields.find(f => f.name === 'message').value;
    assert.match(message, /NOT GRANTED \/ INCOMPLETE — do not send SMS/);
    assert.match(message, /Submitted at: \d{4}-\d{2}-\d{2}T/);
    assert.ok(message.endsWith(valid.message));
    assert.equal(webhook.smsConsent, false);
    assert.equal(webhook.consentText, '');
  }
});

test('client-reported positive consent forwards disclosure and timestamp without asserting verified permission', async () => {
  const env = { ...emailEnv, HUBSPOT_PORTAL_ID: 'test', HUBSPOT_FORM_GUID: 'form', CONTACT_WEBHOOK_URL: 'https://receiver.example.test' };
  const r = route(env, async url => url.includes('hsforms') ? Response.json({ inlineMessage: 'accepted' }) :
    url.includes('receiver.example.test') ? Response.json({ accepted: true, receiptId: 'test' }) : Response.json({ id: 'accepted' }));
  const disclosure = 'Optional: Yes, I agree to receive calls and text messages from B&B Global Services about my insurance quote/request. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of any purchase, and you can send this request without it.';
  assert.equal((await r.submit({ ...valid, formType: 'insurance-quote', quoteType: 'Commercial', phone: '+16035550100', smsConsent: true, consentText: disclosure })).status, 200);
  const email = JSON.parse(r.calls.find(c => c.url.includes('resend.com')).options.body);
  const crm = JSON.parse(r.calls.find(c => c.url.includes('hsforms')).options.body);
  const webhook = JSON.parse(r.calls.find(c => c.url.includes('receiver.example.test')).options.body);
  assert.match(email.html, /REPORTED YES — verify explicit opt-in and current permission before SMS/);
  assert.match(email.html, /Client-reported consent disclosure/);
  assert.ok(email.html.includes('B&amp;B Global Services'));
  const message = crm.fields.find(f => f.name === 'message').value;
  assert.match(message, /REPORTED YES — verify explicit opt-in and current permission before SMS/);
  assert.ok(message.includes(disclosure));
  assert.ok(message.includes(webhook.submittedAt));
  assert.ok(message.endsWith(valid.message));
  assert.equal(webhook.smsConsent, true);
  assert.equal(webhook.consentText, disclosure);
  assert.equal(webhook.smsSendAllowed, false);
  assert.equal(webhook.consentLocale, 'en');
  assert.equal(webhook.consentVersion, 'optional-sms-catalog-v1');
  assert.equal(webhook.consentPhone, '+16035550100');
});

const exactContactDisclosure = 'Optional: Yes, I agree to receive calls and text messages from B&B Global Services LLC about my request. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of any purchase, and you can send this request without it.';
for (const [name, variant] of [
  ['invented disclosure', { phone: '+16035550100', consentText: 'I consent to absolutely anything' }],
  ['invalid phone', { phone: 'not a phone', consentText: exactContactDisclosure }],
  ['wrong form disclosure', { phone: '+16035550100', formType: 'insurance-quote', consentText: exactContactDisclosure }],
]) {
  test('unverified consent rejected: ' + name, async () => {
    const r = route({ CONTACT_WEBHOOK_URL: 'https://receiver.example.test' }, async () => Response.json({ accepted: true, receiptId: 'test' }));
    assert.equal((await r.submit({ ...valid, ...variant, smsConsent: true })).status, 200);
    const body = JSON.parse(r.calls[0].options.body);
    assert.equal(body.smsConsent, false);
    assert.equal(body.consentText, '');
  });
}

for (const locale of ['en', 'es', 'it', 'pt']) {
  for (const formType of ['contact', 'insurance-quote']) {
    test('canonical reported consent only: ' + locale + ' ' + formType, async () => {
      const catalogExports = {};
      const code = fs.readFileSync('lib/i18n/messages/' + locale + '.ts', 'utf8');
      vm.runInNewContext(ts.transpileModule(code, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
      }).outputText, { exports: catalogExports });
      const catalog = catalogExports[locale];
      const consentText = formType === 'insurance-quote' ? catalog.quote.smsConsent : catalog.form.smsConsent;
      const r = route({ CONTACT_WEBHOOK_URL: 'https://receiver.example.test' }, async () => Response.json({ accepted: true, receiptId: 'test' }));
      assert.equal((await r.submit({ ...valid, formType, phone: '+1 (603) 555-0100', smsConsent: true, consentText })).status, 200);
      const body = JSON.parse(r.calls[0].options.body);
      assert.equal(body.smsConsent, true);
      assert.equal(body.smsSendAllowed, false);
      assert.equal(body.consentPhone, '+16035550100');
      assert.equal(body.consentText, consentText);
      assert.equal(body.consentLocale, locale);
    });
  }
}
