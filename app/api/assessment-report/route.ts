import { createHash } from "node:crypto";
import { assessmentQuestions, noFocusGapsMessage } from "@/lib/content/assessment";
import { buildAssessmentReport, intentOptions } from "@/lib/assessmentReport";
import { siteConfig } from "@/lib/siteConfig";

export const runtime = "nodejs";

type Destination = "not_configured" | "unconfirmed" | "accepted";
const limit = 8192;
const emailPattern = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/u;
const textPattern = /^[^\u0000-\u001f\u007f]+$/u;

function response(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

async function readBody(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > limit || !request.body) throw new Error("Invalid body");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let value = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      total += chunk.value.byteLength;
      if (total > limit) throw new Error("Body too large");
      value += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(value + decoder.decode());
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function validate(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const input = data as Record<string, unknown>;
  if (Object.keys(input).some(k => !["answers", "company", "email", "intent", "callback", "phone", "website"].includes(k))) return null;
  if (input.website !== undefined && input.website !== "") return null;
  if (typeof input.email !== "string" || typeof input.company !== "string" ||
      typeof input.callback !== "boolean" || (input.intent !== undefined && typeof input.intent !== "string")) return null;
  const email = input.email.trim();
  const company = input.company.trim();
  if (email.length > 254 || !emailPattern.test(email) || !company || company.length > 160 || !textPattern.test(company)) return null;
  const intent = input.intent === "" || input.intent === undefined
    ? (["unknown", "Not answered"] as const)
    : intentOptions.find(([key]) => key === input.intent);
  if (!intent || !input.answers || typeof input.answers !== "object" || Array.isArray(input.answers)) return null;
  if (Object.keys(input.answers).length !== assessmentQuestions.length) return null;
  const given = input.answers as Record<string, unknown>;
  const answers: Record<string, number> = {};
  for (const q of assessmentQuestions) {
    if (!Object.hasOwn(given, q.id) || !q.options.some(o => o.score === given[q.id])) return null;
    answers[q.id] = given[q.id] as number;
  }
  let phone: string | undefined;
  if (input.callback) {
    if (typeof input.phone !== "string" || input.phone.length > 32 ||
        !/^\+?[\d ().-]+$/.test(input.phone.trim())) return null;
    const digits = input.phone.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) return null;
    phone = input.phone.trim().startsWith("+") ? "+" + digits : digits;
  } else if (input.phone !== undefined && input.phone !== "") return null;
  return { email, company, answers, intent: intent[0], intentLabel: intent[1], callback: input.callback, phone };
}

async function sendEmail(input: { key: string; from?: string; to?: string; subject: string; text: string }): Promise<Destination> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !input.from || !input.to) return "not_configured";
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4500),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": input.key },
      body: JSON.stringify({ from: input.from, to: [input.to], subject: input.subject, text: input.text }),
    });
    if (!result.ok) return "unconfirmed";
    const receipt = await result.json();
    return typeof receipt?.id === "string" && !!receipt.id.trim() ? "accepted" : "unconfirmed";
  } catch { return "unconfirmed"; }
}

async function captureCrm(data: Record<string, unknown>, key: string): Promise<Destination> {
  const configured = process.env.ASSESSMENT_CRM_WEBHOOK_URL;
  const token = process.env.ASSESSMENT_CRM_WEBHOOK_TOKEN?.trim();
  if (!configured || !token) return "not_configured";
  try {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return "unconfirmed";
    const result = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4500),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ ...data, requestId: key }),
    });
    if (!result.ok) return "unconfirmed";
    const receipt = await result.json();
    return receipt?.accepted === true && typeof receipt?.receiptId === "string" && !!receipt.receiptId.trim()
      ? "accepted" : "unconfirmed";
  } catch { return "unconfirmed"; }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const self = new URL(request.url).origin;
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== self)) {
    return response({ error: "Submit the assessment from its original page." }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return response({ error: "Invalid assessment request." }, 415);
  }
  let raw: unknown;
  try { raw = await readBody(request); } catch { return response({ error: "Invalid assessment request." }, 400); }
  const input = validate(raw);
  if (!input) return response({ error: "Enter a valid email and company name, and provide a valid number only if you want a callback." }, 422);

  const { email, company, answers, intent, intentLabel, callback, phone } = input;
  const report = buildAssessmentReport(answers);
  const key = createHash("sha256").update(JSON.stringify({ email, company, answers, intent, callback, phone })).digest("hex");
  const from = process.env.ASSESSMENT_FROM_EMAIL || process.env.CONTACT_FROM_EMAIL;
  const callbackLine = callback ? `Callback requested: ${phone}` : "Callback not requested.";
  const crmLead = { source: "technology-health-check", email, company, intent90Days: intent, qualification: intent === "unknown" ? "pending_intent" : "ready_for_review", callbackRequested: callback,
    ...(callback && phone ? { phone } : {}), score: report.total, maxScore: report.maxScore, tier: report.tier.label,
    smsConsent: false, newsletterOptIn: false };
  const crm = await captureCrm(crmLead, `assessment/crm/${key}`);
  if (crm !== "accepted") {
    return response({ error: "We couldn’t confirm your request. Your answers are still here. Please try again.",
      capture: { operatorInbox: "not_attempted", crm } }, 503);
  }

  const areaText = report.areas.map(area => `${area.pillar}: ${area.score}/3`).join("\n");
  const nextSteps = report.focus.length === 0 ? noFocusGapsMessage : report.focus.map(area => `• ${area.pillar}: ${siteConfig.url}/services/${area.serviceSlug}`).join("\n");
  const fee = report.tier.recommendedOffer.includes("€750")
    ? "\nThe €750 is credited in full if you continue to the €4,500 Production Reliability Sprint." : "";
  const [operatorInbox, reportEmail] = await Promise.all([
    sendEmail({ key: `assessment/intake/${key}`, from, to: process.env.ASSESSMENT_LEADS_TO_EMAIL || process.env.CONTACT_TO_EMAIL,
      subject: "Technology Health Check: new assessment",
      text: `Company: ${company}\nEmail: ${email}\n90-day intent: ${intentLabel}\n${callbackLine}\nScore: ${report.total}/${report.maxScore} (${report.tier.label})\nNo SMS or newsletter consent.` }),
    sendEmail({ key: `assessment/report/${key}`, from, to: email,
    subject: "Your B&B Technology Health Check report",
    text: `Your private self-assessment result: ${report.total}/${report.maxScore} (${report.percent}%) — ${report.tier.label}\n\n${report.tier.summary}\n\nBreakdown\n${areaText}\n\nFocus areas\n${nextSteps}\n\nRecommended next step: ${report.tier.recommendedOffer}${fee}\n${siteConfig.url}/pricing\n\nBased on your answers, not an independent audit. This requested report is not a newsletter subscription.` }),
  ]);
  return response({ report, capture: { operatorInbox, crm }, reportEmail }, 200);
}
