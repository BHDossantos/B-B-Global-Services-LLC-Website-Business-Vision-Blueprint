const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const exportsObj = {};
const source = fs.readFileSync('lib/service-inquiry.ts', 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
vm.runInNewContext(compiled, { exports: exportsObj, encodeURIComponent });
const { serviceContactHref, serviceBookingHref } = exportsObj;
const serviceSource = fs.readFileSync('lib/content/services.ts', 'utf8');
const contactForm = fs.readFileSync('components/ContactForm.tsx', 'utf8');
const services = [...serviceSource.matchAll(/slug: "([^"]+)",\s*title: "([^"]+)"/g)];

test('every canonical service reaches its selectable service on the contact form', () => {
  assert.ok(services.length >= 7);
  for (const [, slug, title] of services) {
    const href = serviceContactHref(slug);
    assert.equal(new URL(href, 'https://example.test').pathname, '/contact');
    assert.equal(new URL(href, 'https://example.test').searchParams.get('service'), slug);
    assert.equal(serviceBookingHref('/contact', slug), href);
    assert.ok(contactForm.includes(JSON.stringify(title)), title);
  }
});

test('service query is encoded and a real scheduling link is unchanged', () => {
  assert.equal(serviceContactHref('test/slug&x=a#fragment'), '/contact?service=test%2Fslug%26x%3Da%23fragment');
  const calendar = 'https://calendly.com/example/discovery?month=2027-01';
  assert.equal(serviceBookingHref(calendar, 'cloud-devops'), calendar);
});

test('prominent service-page and bottom-banner CTAs use the contextual booking route', () => {
  const page = fs.readFileSync('app/services/[slug]/page.tsx', 'utf8');
  const banner = fs.readFileSync('components/CTABanner.tsx', 'utf8');
  const contact = fs.readFileSync('app/contact/page.tsx', 'utf8');
  assert.match(page, /serviceBookingHref\(siteConfig\.bookingUrl, service\.slug\)/);
  assert.equal([...page.matchAll(/href=\{bookingHref\}/g)].length, 2);
  assert.equal([...page.matchAll(/href=\{proposalHref\}/g)].length, 2);
  assert.match(page, /<CTABanner bookingHref=\{bookingHref\} \/>/);
  assert.match(banner, /bookingHref = siteConfig\.bookingUrl/);
  assert.match(banner, /<Button href=\{bookingHref\}/);
  assert.match(contact, /getService\(service\)\?\.title/);
  assert.match(contactForm, /services\.includes\(initialService\) \? initialService : ""/);
});
