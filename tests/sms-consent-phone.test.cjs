// Run the actual pure helper and both customer form submit handlers with synthetic input.
// No browser, contact, real quote, network, provider, or credentials.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function moduleFrom(file, context = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  vm.runInNewContext(code, { exports, ...context });
  return exports;
}
const helper = moduleFrom("lib/smsConsentPhone.ts");
for (const [raw, normalized] of [
  ["+1 (202) 555-0100", "+12025550100"],
  ["+34 600 000 000", "+34600000000"],
  ["+39 300 000 0000", "+393000000000"],
  ["+55 11 90000 0000", "+5511900000000"],
  ["202-555-0100", null],
  ["", null],
  ["00442000000000", null],
  ["+0 123456789", null],
  ["+1 123", null],
  ["+1234567890123456", null],
  ["+1 202 555 0100 ext 4", null],
  [null, null],
]) {
  test("shared SMS format: " + String(raw), () => {
    assert.equal(helper.normalizeSmsConsentPhone(raw), normalized);
    assert.equal(helper.needsInternationalSmsPhone(true, raw), normalized === null);
    assert.equal(helper.needsInternationalSmsPhone(false, raw), false);
  });
}
function prepare(component, t, fields, response) {
  const states = [], calls = [];
  let reset = false, focused = false;
  class Field {
    focus() { focused = true; }
  }
  const phone = new Field();
  const form = {
    fields,
    elements: { namedItem: name => name === "phone" ? phone : null },
    reset: () => { reset = true; },
  };
  const jsx = (type, props) => ({ type, props });
  const componentName = component + "Form";
  const mod = moduleFrom("components/" + componentName + ".tsx", {
    HTMLInputElement: Field,
    FormData: class { constructor(form) { this.form = form; } entries() { return Object.entries(this.form.fields); } },
    require(name) {
      if (name === "react") return { useState: initial => {
        const calls = [];
        states.push(calls);
        return [initial, v => calls.push(v)];
      } };
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "next/link") return () => null;
      if (name === "./Icon") return { Icon: () => null };
      if (name === "./ui") return { cn: (...classes) => classes.join(" ") };
      if (name === "@/lib/smsConsentPhone") return helper;
      throw Error("Unexpected import " + name);
    },
    fetch: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body) });
      return response;
    },
  });
  const rendered = mod[componentName]({ t });
  assert.equal(rendered.type, "form");
  return {
    invoke: () => rendered.props.onSubmit({ preventDefault() {}, currentTarget: form }),
    states, calls,
    reset: () => reset,
    focused: () => focused,
  };
}
for (const locale of ["en", "es", "it", "pt"]) {
  const catalog = moduleFrom("lib/i18n/messages/" + locale + ".ts")[locale];
  for (const [component, t] of [["Contact", catalog.form], ["Quote", catalog.quote]]) {
    test(component + " " + locale + ": unchecked local intake remains available; checked invalid never fetches", async () => {
      const basic = { name: "Fixture", email: "fixture@example.test", message: "Synthetic request", phone: "2025550100" };
      const unchecked = prepare(component, t, basic, { ok: true });
      await unchecked.invoke();
      assert.equal(unchecked.calls.length, 1);
      assert.equal(unchecked.calls[0].body.smsConsent, false);
      assert.equal(unchecked.calls[0].body.consentText, undefined);
      assert.equal(unchecked.reset(), true);
      for (const value of ["", "2025550100"]) {
        const checked = prepare(component, t, { ...basic, phone: value, sms_consent: "on" }, { ok: true });
        await checked.invoke();
        assert.equal(checked.calls.length, 0);
        assert.equal(checked.focused(), true);
        assert.equal(checked.states[2].at(-1), true);
        assert.equal(checked.reset(), false);
      }
      assert.ok(t.phonePlaceholder.startsWith("+"));
      assert.ok(t.smsPhoneHelp.length > 20);
      assert.ok(t.smsPhoneError.length > 20);
    });
    test(component + " " + locale + ": corrected optional SMS sends exact disclosure; failed server preserves fields", async () => {
      const basic = { name: "Fixture", email: "fixture@example.test", message: "Synthetic request", phone: t.phonePlaceholder, sms_consent: "on" };
      const accepted = prepare(component, t, basic, { ok: true });
      await accepted.invoke();
      assert.equal(accepted.calls[0].url, "/api/contact");
      assert.equal(accepted.calls[0].body.smsConsent, true);
      assert.equal(accepted.calls[0].body.consentText, t.smsConsent);
      assert.equal(accepted.calls[0].body.sms_consent, undefined);
      assert.equal(accepted.reset(), true);
      const unavailable = prepare(component, t, basic, { ok: false, json: async () => ({ error: "Try later" }) });
      await unavailable.invoke();
      assert.equal(unavailable.calls.length, 1);
      assert.equal(unavailable.states[0].at(-1), "error");
      assert.equal(unavailable.reset(), false);
    });
  }
}
