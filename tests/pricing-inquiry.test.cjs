const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const read = (p) => fs.readFileSync(p, "utf8");
const exportsOf = (p) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(p), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports });
  return exports;
};
test("all package links select a stable canonical inquiry, including legacy identifiers", () => {
  const { pricingInquiryHref, pricingInquiryService, pricingOffers } = exportsOf("lib/pricing-inquiry.ts");
  pricingOffers.forEach((offer, i) => {
    const url = new URL(pricingInquiryHref(i), "https://bnbglobal.net");
    assert.equal(url.pathname, "/contact");
    assert.equal(pricingInquiryService(url.searchParams.get("service")), offer);
    assert.equal(pricingInquiryService(offer), offer);
  });
  assert.equal(pricingInquiryService("€750 Cloud Cost and Reliability Check"), pricingOffers[0]);
  assert.equal(pricingInquiryService("production-reliability-sprint"), pricingOffers[1]);
  assert.equal(pricingInquiryService("unknown"), undefined);
  assert.equal(pricingInquiryHref(100), "/contact");
});
test("four locales contain consistent offer amounts and guarantee, with matching option order", () => {
  for (const locale of ["en", "es", "it", "pt"]) {
    const source = read(`lib/i18n/messages/${locale}.ts`);
    const pricing = source.slice(source.indexOf("    pricing: {"), source.indexOf("    about: {", source.indexOf("    pricing: {")));
    const options = source.match(/    services: \[[\s\S]*?\n    \],/)[0].match(/"[^"\n]*"/g);
    assert.equal(options.length, 11, locale);
    assert.match(options[0], /1[.,]500/);
    assert.match(options[9], /6[.,]500/);
    assert.match(options[10], /8[.,]000/);
    assert.match(pricing, /guarantee: "[^"\n]*3/);
    assert.match(pricing, /guaranteeScope:/);
    assert.doesNotMatch(pricing, /€750|4[.,]500|credit:/);
  }
  assert.match(read("lib/i18n/messages/en.ts"), /If the Triage doesn't find at least 3 changes worth making, you don't pay for it\./);
});
test("pricing and contact pages actually wire package context to the inquiry dropdown", () => {
  assert.match(read("app/pricing/page.tsx"), /href=\{pricingInquiryHref\(0\)\}/);
  assert.match(read("app/pricing/page.tsx"), /href=\{pricingInquiryHref\(i\)\}/);
  assert.match(read("app/contact/page.tsx"), /pricingInquiryService\(service\) \?\? getService\(service\)/);
  assert.match(read("components/ContactForm.tsx"), /pricingOffers\[0\][\s\S]*pricingOffers\[1\][\s\S]*pricingOffers\[2\]/);
});
