const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const vm = require("node:vm");
const fs = require("node:fs");

const source = fs.readFileSync("app/solutions/page.tsx", "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});
function Button() {}
function SolutionCard() {}
function nodes(node) {
  if (!node || typeof node !== "object") return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
}
async function render(locale) {
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      switch (name) {
        case "@/lib/i18n": return {
          getLocale: async () => locale,
          getMessages: () => ({ pages: { solutions: { eyebrow: "Solutions", title: "Solutions", description: "" } }, cta: { bookConsultation: "Contact" } }),
        };
        case "@/components/PageHeader": return { PageHeader: () => null };
        case "@/components/ui": return { Section: () => null, Button };
        case "@/components/cards": return { SolutionCard };
        case "@/components/CTABanner": return { CTABanner: () => null };
        case "@/lib/content/i18n": return { localizedSolutions: () => [{ slug: "one" }, { slug: "two" }] };
        case "@/lib/siteConfig": return { siteConfig: { bookingUrl: "/contact" } };
        default: return require(name);
      }
    },
  });
  return nodes(await exports.default());
}
for (const [locale, heading, free, paid] of [
  ["en", "Not sure where to start?", "Start the free health check", "View service options and pricing"],
  ["pt", "Não sabe por onde começar?", "Iniciar a avaliação gratuita", "Ver serviços e preços"],
  ["es", "¿No sabes por dónde empezar?", "Empezar la evaluación gratuita", "Ver servicios y precios"],
  ["it", "Non sai da dove iniziare?", "Inizia la valutazione gratuita", "Vedi servizi e prezzi"],
]) {
  test(`solutions ${locale} offers two localized self-guided paths without changing existing cards`, async () => {
    const all = await render(locale);
    const section = all.find(n => n.type === "section" && n.props["aria-labelledby"] === "solution-starting-point");
    assert.ok(section);
    const start = nodes(section);
    assert.equal(start.find(n => n.type === "h2").props.children, heading);
    assert.deepEqual(Array.from(start.filter(n => n.type === Button), n => [n.props.href, n.props.children]), [
      ["/assessment", free], ["/pricing", paid],
    ]);
    assert.ok(start.filter(n => n.type === Button).every(n => !n.props.external));
    assert.equal(all.filter(n => n.type === SolutionCard).length, 2);
    assert.equal(all.filter(n => n.type === Button && n.props.href === "/contact").length, 1);
    assert.ok(!start.some(n => n.type === "form" || n.type === "input"));
  });
}
