const {readFileSync}=require("node:fs");
const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");

const source=readFileSync(require("node:path").join(__dirname,"../components/AssessmentTool.tsx"),"utf8");
const expression=source.match(/href=\{siteConfig\.bookingUrl\}[\s\S]+?>\s*\{([\s\S]*?)\}\s*<Icon/);
test("contact destinations request a call rather than claim a booking",()=>{
  assert.ok(expression);
  for(const bookingUrl of ["/contact","/contact/","/contact?service=cloud","/it/contact","/pt-BR/contact#inquiry"]){
    assert.equal(vm.runInNewContext(expression[1],{siteConfig:{bookingUrl}}),"Request a discovery call");
  }
});
test("an actual scheduler retains the booking CTA",()=>{
  assert.ok(expression);
  assert.equal(vm.runInNewContext(expression[1],{siteConfig:{bookingUrl:"https://calendly.com/example/discovery"}}),"Book a 20-minute call");
});
