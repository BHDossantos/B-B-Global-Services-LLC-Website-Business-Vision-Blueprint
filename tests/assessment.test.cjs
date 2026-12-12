const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');

const SITE = 'https://example.test';
const CRM = 'https://crm.example.test/assessments';
function setup({ operator = true, crm = true, report = true } = {}) {
  const states = [], requests = [], provider = [], cache = new Map();
  let cursor = 0;
  const react = { ...require('react'),
    useState(initial) {
      const slot = cursor++;
      if (!(slot in states)) states[slot] = initial;
      return [states[slot], value => { states[slot] = typeof value === 'function' ? value(states[slot]) : value; }];
    }
  };
  const env = {
    RESEND_API_KEY:'mock-not-a-secret', ASSESSMENT_CRM_WEBHOOK_URL:CRM,
    ASSESSMENT_CRM_WEBHOOK_TOKEN:'mock-not-a-secret', ASSESSMENT_FROM_EMAIL:'reports@example.test',
    ASSESSMENT_LEADS_TO_EMAIL:'team@example.test'
  };
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}
    }).outputText;
    vm.runInNewContext(source, { exports, URL, Request, Response, TextDecoder, AbortSignal, URLSearchParams,
      process:{env}, FormData:class { constructor(fields) { this.fields = fields; } get(k) { return this.fields[k]; } },
      async fetch(url, options) {
        if (url === '/api/assessment-report') {
          requests.push(JSON.parse(options.body));
          return load(path.resolve('app/api/assessment-report/route.ts')).POST(new Request(SITE + url, options));
        }
        const body = JSON.parse(options.body);
        provider.push({url:String(url), body, key:options.headers['Idempotency-Key']});
        if (String(url) === CRM) return Response.json(crm ? {accepted:true,receiptId:'crm-mock'} : {accepted:true});
        assert.equal(String(url),'https://api.resend.com/emails');
        const ok = body.to[0] === 'team@example.test' ? operator : report;
        return Response.json(ok ? {id:'mock-provider-id'} : {}, {status:ok?200:503});
      },
      require(name) {
        if (name === 'react') return react;
        if (name === 'next/link') return {default:'a'};
        if (name.endsWith('/Icon') || name === './Icon') return {Icon:()=>null};
        if (name.startsWith('@/') || name.startsWith('.')) {
          let dest = name.startsWith('@/') ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file),name);
          dest += fs.existsSync(dest+'.ts')?'.ts':'.tsx';
          return load(dest);
        }
        return require(name);
      }
    });
    cache.set(file,exports);
    return exports;
  }
  const { AssessmentTool }=load(path.resolve('components/AssessmentTool.tsx'));
  const { assessmentQuestions }=load(path.resolve('lib/content/assessment.ts'));
  const answers=Object.fromEntries(assessmentQuestions.map((q,i)=>[q.id,i===0?0:3]));
  const render=()=>{cursor=0;return AssessmentTool();};
  function nodes(x) {
    if (!x || typeof x !== 'object') return [];
    return [x,...[].concat(x.props?.children??[]).flat(Infinity).flatMap(nodes)];
  }
  function text(x) {
    if (typeof x === 'string' || typeof x === 'number') return String(x);
    return [].concat(x?.props?.children??[]).flat(Infinity).map(text).join('');
  }
  const fields={email:'person@gmail.com',company:'Example & <Co>',intent:'planning',website:''};
  const button=(label)=>nodes(render()).find(n=>n.type==='button'&&text(n).includes(label));
  const api=(data={}, init={})=>load(path.resolve('app/api/assessment-report/route.ts')).POST(new Request(SITE+'/api/assessment-report',{
    method:'POST',headers:{'Content-Type':'application/json',...init.headers},
    body:JSON.stringify({answers,email:fields.email,company:fields.company,intent:fields.intent,callback:false,...data})
  }));
  return {provider,requests,env,render,nodes,text,button,api,
    finish() { for (const q of assessmentQuestions) button(q.options.find(o=>o.score===answers[q.id]).label).props.onClick(); },
    submit(extra={}) { return nodes(render()).find(n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:{...fields,...extra}}); },
  };
}

test('after question eight the public tool shows one finding and gates full report with no request',()=>{
  const h=setup();h.finish();const t=h.text(h.render());
  assert.match(t,/One finding from your answers/);
  assert.match(t,/technology priorities are not consistently translated/);
  assert.doesNotMatch(t,/Your maturity by area|Recommended next step|21\/24|87%|88%/);
  assert.equal(h.provider.length,0);assert.equal(h.requests.length,0);
  const fields=h.nodes(h.render()).filter(n=>n.type==='input');
  assert.equal(fields.find(n=>n.props.name==='email').props.required,true);
  assert.equal(fields.find(n=>n.props.name==='company').props.required,true);
  assert.equal(fields.some(n=>n.props.name==='phone'),false);
  assert.equal(fields.find(n=>n.props.name==='callback').props.checked,false);
});

test('public form accepts a personal email and unlocks server-generated score only after capture',async()=>{
  const h=setup();h.finish();await h.submit();
  assert.match(h.text(h.render()),/Your maturity by area/);
  assert.match(h.text(h.render()),/21\/24/);
  assert.match(h.text(h.render()),/queued for email/);
  assert.equal(h.requests.length,1);assert.equal(h.requests[0].phone,undefined);
  assert.equal(h.requests[0].score,undefined);
  const crm=h.provider.find(p=>p.url===CRM);
  assert.equal(crm.body.smsConsent,false);assert.equal(crm.body.newsletterOptIn,false);
  assert.equal(crm.body.intent90Days,'planning');
  const email=h.provider.find(p=>p.body.to?.[0]==='person@gmail.com');
  assert.match(email.body.text,/Recovery/i);
  assert.match(email.body.text,/Strategy & Roadmap: 0\/3/);
  assert.match(email.body.text,/Recommended next step/);
  assert.equal('html' in email.body,false);
});

test('validation rejects injected report scores, missing company, malformed answers, callback without phone, unsolicited phone or cross-site submissions',async()=>{
  const h=setup();
  for (const input of [{score:24},{company:' '},{email:'broken'},{answers:{}},{callback:true},{callback:false,phone:'6175550100'},{smsConsent:true}])
    assert.equal((await h.api(input)).status,422);
  assert.equal((await h.api({}, {headers:{origin:'https://wrong.example.test'}})).status,403);
  assert.equal(h.provider.length,0);
});

test('a selected callback requires a number and is captured without granting SMS consent',async()=>{
  const h=setup();h.finish();
  h.nodes(h.render()).find(n=>n.type==='input'&&n.props.name==='callback').props.onChange({currentTarget:{checked:true}});
  assert.equal(h.nodes(h.render()).find(n=>n.type==='input'&&n.props.name==='phone').props.required,true);
  await h.submit({phone:'+1 617 555 0100'});
  const crm=h.provider.find(x=>x.url===CRM).body;
  assert.equal(crm.phone,'+16175550100');assert.equal(crm.callbackRequested,true);assert.equal(crm.smsConsent,false);
});

test('unconfirmed lead intake keeps full report gated and never sends a customer email',async()=>{
  const h=setup({operator:false,crm:false});h.finish();await h.submit();
  assert.match(h.text(h.render()),/couldn’t confirm your request/);
  assert.doesNotMatch(h.text(h.render()),/Your maturity by area|21\/24/);
  assert.equal(h.provider.some(p=>p.body.to?.[0]==='person@gmail.com'),false);
  const data=await (await h.api()).json();
  assert.deepEqual(data.capture,{operatorInbox:'not_attempted',crm:'unconfirmed'});
  assert.equal(data.report,undefined);
});

test('CRM, intake email and report email outcomes stay separate; retries reuse provider idempotency keys',async()=>{
  const h=setup({report:false,operator:false});
  for(let n=0;n<2;n++){
    const r=await h.api();assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    const d=await r.json();
    assert.deepEqual(d.capture,{operatorInbox:'unconfirmed',crm:'accepted'});
    assert.equal(d.reportEmail,'unconfirmed');assert.equal(d.report.total,21);
  }
  const keys=h.provider.map(p=>p.key);
  assert.deepEqual(keys.slice(0,3),keys.slice(3));
  assert.equal(new Set(keys).size,3);
});

test('missing CRM is a launch gate, not an implicit switch to email capture',async()=>{
  const h=setup();delete h.env.ASSESSMENT_CRM_WEBHOOK_URL;
  const r=await h.api(),d=await r.json();
  assert.equal(r.status,503);assert.equal(d.capture.crm,'not_configured');
  assert.equal(d.report,undefined);assert.equal(h.provider.length,0);
});

test('90-day intent is optional; skipped intent stays unqualified',async()=>{
  const h=setup();h.finish();
  const select=h.nodes(h.render()).find(n=>n.type==='select'&&n.props.name==='intent');
  assert.notEqual(select.props.required,true);
  await h.submit({intent:''});
  assert.match(h.text(h.render()),/Your maturity by area/);
  const saved=h.provider.find(p=>p.url===CRM).body;
  assert.equal(saved.intent90Days,'unknown');
  assert.equal(saved.qualification,'pending_intent');
});
