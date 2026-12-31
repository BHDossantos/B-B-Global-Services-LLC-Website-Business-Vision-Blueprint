import { NextResponse } from "next/server";
import { siteConfig } from "@/lib/siteConfig";
import { rateLimited } from "@/lib/rateLimit";
import { normalizeSmsConsentPhone } from "@/lib/smsConsentPhone";
import { en } from "@/lib/i18n/messages/en";
import { es } from "@/lib/i18n/messages/es";
import { it } from "@/lib/i18n/messages/it";
import { pt } from "@/lib/i18n/messages/pt";

export const runtime = "nodejs";

type ContactPayload = {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  companySize?: string;
  service?: string;
  budget?: string;
  timeline?: string;
  message?: string;
  /** Which form produced this lead, e.g. "insurance-quote". */
  formType?: string;
  /** What the person is requesting a quote for. */
  quoteType?: string;
  /** True when the SMS/calls consent disclosure was shown and accepted. */
  smsConsent?: boolean;
  /** Exact disclosure text displayed at opt-in (kept for TCPA records). */
  consentText?: string;
  company_website?: string; // honeypot
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Lead = {
  name: string;
  company: string;
  email: string;
  phone: string;
  companySize: string;
  service: string;
  budget: string;
  timeline: string;
  message: string;
  formType: string;
  quoteType: string;
  smsConsent: boolean;
  consentText: string;
  consentLocale: string;
  consentVersion: string;
  consentPhone: string;
  /** Intake is not a durable authorization to text. */
  smsSendAllowed: false;
  submittedAt: string;
};

/** Best-effort per-IP limit: 5 submissions per 10 minutes per instance. */
const CONTACT_LIMIT = 5;
const CONSENT_CATALOG_VERSION = "optional-sms-catalog-v1";
const CONSENT_CATALOG = { en, es, it, pt };

/** Exact current catalog match and E.164-shaped number only; client assertion
 * is still unverified. Do not infer a country code or prove phone ownership.
 */
function reportedConsent(data: ContactPayload) {
  const phone = normalizeSmsConsentPhone(data.phone);
  const form = data.formType || "contact";
  if (data.smsConsent !== true || phone === null ||
      (form !== "contact" && form !== "insurance-quote")) return null;
  for (const [locale, catalog] of Object.entries(CONSENT_CATALOG)) {
    const text = form === "insurance-quote" ? catalog.quote.smsConsent : catalog.form.smsConsent;
    if (data.consentText === text) return { phone, locale, text };
  }
  return null;
}
const CONTACT_WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  if (rateLimited(request, "contact", CONTACT_LIMIT, CONTACT_WINDOW_MS)) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": "600" } }
    );
  }

  let data: ContactPayload;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    data = body as ContactPayload;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Reject malformed types before calling string methods or forwarding data.
  const textFields: (keyof ContactPayload)[] = [
    "name", "company", "email", "phone", "companySize", "service", "budget",
    "timeline", "message", "formType", "quoteType", "consentText", "company_website",
  ];
  if (textFields.some((key) => data[key] !== undefined &&
      (typeof data[key] !== "string" || (data[key] as string).length > 5000)) ||
      (data.smsConsent !== undefined && typeof data.smsConsent !== "boolean")) {
    return NextResponse.json({ error: "Invalid field value." }, { status: 422 });
  }

  // Honeypot: silently accept to avoid tipping off bots.
  if (data.company_website) {
    return NextResponse.json({ ok: true });
  }

  // Server-side validation.
  const errors: string[] = [];
  if (!data.name?.trim()) errors.push("Name is required.");
  if (!data.email?.trim() || !EMAIL_RE.test(data.email)) {
    errors.push("A valid email is required.");
  }
  const isQuote = data.formType === "insurance-quote";
  if (!isQuote && !data.message?.trim()) errors.push("Message is required.");
  if (isQuote && !data.phone?.trim()) errors.push("Phone number is required.");

  if (errors.length > 0) {
    return NextResponse.json({ error: errors.join(" ") }, { status: 422 });
  }

  const consent = reportedConsent(data);
  const lead: Lead = {
    name: data.name!.trim(),
    company: data.company?.trim() || "",
    email: data.email!.trim(),
    phone: data.phone?.trim() || "",
    companySize: data.companySize || "",
    service: data.service || "",
    budget: data.budget || "",
    timeline: data.timeline || "",
    message:
      data.message?.trim() ||
      (data.quoteType ? `Insurance quote request: ${data.quoteType}` : "Insurance quote request"),
    formType: data.formType?.trim() || "contact",
    quoteType: data.quoteType?.trim() || "",
    // An unchecked or incomplete form must not confer SMS consent. The
    // submitted flag/disclosure are evidence reported by the client, not
    // independent proof of an explicit opt-in.
    smsConsent: consent !== null,
    consentText: consent?.text || "",
    consentLocale: consent?.locale || "",
    consentVersion: consent ? CONSENT_CATALOG_VERSION : "",
    consentPhone: consent?.phone || "",
    smsSendAllowed: false,
    submittedAt: new Date().toISOString(),
  };

  const score = scoreLead(lead);

  // Only an operator destination's acceptance can acknowledge intake. An
  // auto-reply is not a record in the team's inbox/CRM. Never use logs as a store.
  const channels = ["team_email", "hubspot", "webhook"] as const;
  const results = await Promise.allSettled([
    sendEmailNotification(lead, score),
    submitToHubSpot(lead),
    postToWebhook({ ...lead, leadScore: score.score, leadRating: score.rating }),
  ]);
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      // Provider errors can contain contact details, credentials and response
      // bodies. Log only the channel, never the exception or submitted lead.
      console.error("contact.destination_unconfirmed", { channel: channels[index] });
    }
  });

  const accepted = results.some((result) => result.status === "fulfilled" && result.value);
  if (!accepted) {
    console.error("contact.intake_unconfirmed");
    return NextResponse.json({
      ok: false,
      error: "We couldn't confirm receipt of your request. Please contact us directly before submitting again.",
    }, { status: 503 });
  }

  // A failed courtesy reply must not invite resubmission after intake succeeded.
  try {
    if (!privateContactRecipient(lead)) await sendAutoReply(lead);
  } catch {
    console.error("contact.autoreply_unconfirmed");
  }

  return NextResponse.json({ ok: true });
}

/** Preserve the same explicit consent status in both human-facing destinations.
 * A positive report must still be checked against an approved opt-in form and
 * send-time consent/revocation controls before any SMS is sent.
 */
function consentSummary(lead: Lead): string {
  return lead.smsConsent
    ? "REPORTED YES — verify explicit opt-in and current permission before SMS"
    : "NOT GRANTED / INCOMPLETE — do not send SMS";
}

function privateContactRecipient(lead: Lead): string | undefined {
  return lead.formType === "contact" ? process.env.CONTACT_PRIVATE_TO_EMAIL?.trim() : undefined;
}

type LeadScore = { score: number; rating: "Hot" | "Warm" | "Cool" };

/**
 * Simple, transparent lead scoring to help prioritize follow-up. Higher
 * budgets, larger companies, near-term timelines, and a named service all
 * raise the score. Tune the weights to match what converts for you.
 */
function scoreLead(lead: Lead): LeadScore {
  let score = 0;

  const budgetPoints: Record<string, number> = {
    "Under €5,000": 5,
    "€5,000–€10,000": 10,
    "€10,000–€25,000": 15,
    "€25,000–€100,000": 30,
    "€100,000–€250,000": 40,
    "€250,000+": 50,
    "Monthly managed services": 35,
    // Earlier dollar options, still accepted from pages cached before the switch.
    "Under $10,000": 5,
    "$10,000–$25,000": 15,
    "$25,000–$100,000": 30,
    "$100,000–$250,000": 40,
    "$250,000+": 50,
  };
  score += budgetPoints[lead.budget] ?? 0;

  const sizePoints: Record<string, number> = {
    "1–25": 5,
    "25–100": 15,
    "100–500": 25,
    "500–1,000": 25,
    "1,000–5,000": 20,
    "5,000+": 15,
  };
  score += sizePoints[lead.companySize] ?? 0;

  const timelinePoints: Record<string, number> = {
    Immediately: 25,
    "1–3 months": 20,
    "3–6 months": 10,
    "6+ months": 5,
    "Just exploring": 2,
  };
  score += timelinePoints[lead.timeline] ?? 0;

  if (lead.service && lead.service !== "Not sure yet") score += 10;
  if (lead.phone) score += 5;
  if (lead.company) score += 5;

  const rating: LeadScore["rating"] =
    score >= 70 ? "Hot" : score >= 40 ? "Warm" : "Cool";
  return { score, rating };
}

/**
 * Email notification via Resend (https://resend.com). Sends to the team and
 * sets reply-to so a reply goes straight back to the prospect.
 * Requires: RESEND_API_KEY, CONTACT_TO_EMAIL, CONTACT_FROM_EMAIL.
 */
async function sendEmailNotification(lead: Lead, score: LeadScore): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = privateContactRecipient(lead) || process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL;
  if (!apiKey || !to || !from) return false;

  const rows = [
    ["Name", lead.name],
    ["Company", lead.company],
    ["Email", lead.email],
    ["Phone", lead.phone],
    ["Company size", lead.companySize],
    ["Service needed", lead.service],
    ["Budget range", lead.budget],
    ["Timeline", lead.timeline],
    ["Quote type", lead.quoteType],
    ["Form", lead.formType],
    [
      "SMS/calls consent",
      consentSummary(lead),
    ],
  ]
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#475569;font-weight:600">${k}</td><td style="padding:4px 0;color:#0f172a">${escapeHtml(
          v
        )}</td></tr>`
    )
    .join("");

  const ratingColor =
    score.rating === "Hot" ? "#13a3a3" : score.rating === "Warm" ? "#2f6bff" : "#64748b";

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px">
      <h2 style="color:#0a1429">New consultation request</h2>
      <p style="display:inline-block;background:${ratingColor};color:#fff;font-size:13px;font-weight:700;padding:4px 12px;border-radius:999px">
        ${score.rating} lead · score ${score.score}
      </p>
      <table style="border-collapse:collapse;font-size:14px;margin-top:8px">${rows}</table>
      <h3 style="color:#0a1429;margin-top:20px">Message</h3>
      <p style="white-space:pre-wrap;font-size:14px;color:#0f172a">${escapeHtml(
        lead.message
      )}</p>
      ${
        lead.smsConsent && lead.consentText
          ? `<h3 style="color:#0a1429;margin-top:20px">Client-reported consent disclosure</h3>
      <p style="font-size:12px;color:#475569;border-left:3px solid #13a3a3;padding-left:10px">${escapeHtml(
        lead.consentText
      )}</p>`
          : ""
      }
      <p style="color:#94a3b8;font-size:12px;margin-top:20px">Submitted ${lead.submittedAt}</p>
    </div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(4000),
    redirect: "error",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: to.split(",").map((e) => e.trim()),
      reply_to: lead.email,
      subject: `[${score.rating}] ${
        lead.formType === "insurance-quote" ? "New insurance quote request" : "New consultation request"
      } — ${lead.name}${
        lead.company ? ` (${lead.company})` : ""
      }`,
      html,
    }),
  });

  if (!res.ok) {
    throw new Error(`Resend failed: ${res.status}`);
  }
  const receipt = await res.json();
  if (typeof receipt?.id !== "string" || !receipt.id.trim()) {
    throw new Error("Resend did not confirm acceptance");
  }
  return true;
}

/**
 * Auto-reply confirmation to the prospect via Resend, so they get an instant,
 * professional acknowledgement. Requires the same Resend env vars.
 */
async function sendAutoReply(lead: Lead): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.CONTACT_FROM_EMAIL;
  // Keep the private delivery inbox out of prospect-facing email headers.
  if (!apiKey || !from) return false;

  const firstName = lead.name.split(" ")[0] || "there";
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;color:#0f172a">
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Thanks for reaching out to B&amp;B Global Services. We've received your
      message and a member of our team will follow up within one business day
      to schedule your discovery call.</p>
      <p>In the meantime, if it's helpful, you can reach us any time here:
      <a href="${siteConfig.calendlyUrl || `${siteConfig.url}/contact`}">get in touch</a>.</p>
      <p>Talk soon,<br/>The B&amp;B Global Services Team</p>
      <p style="color:#94a3b8;font-size:12px;margin-top:20px">
        Technology delivery from idea to operations · bnbglobal.net
      </p>
    </div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(4000),
    redirect: "error",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [lead.email],
      subject: "We received your message — B&B Global Services",
      html,
    }),
  });

  if (!res.ok) {
    throw new Error(`Resend auto-reply failed: ${res.status}`);
  }
  return true;
}

/**
 * Lead capture via HubSpot Forms API.
 * Requires: HUBSPOT_PORTAL_ID, HUBSPOT_FORM_GUID.
 * https://legacydocs.hubspot.com/docs/methods/forms/submit_form
 */
async function submitToHubSpot(lead: Lead): Promise<boolean> {
  const portalId = process.env.HUBSPOT_PORTAL_ID;
  const formGuid = process.env.HUBSPOT_FORM_GUID;
  if (!portalId || !formGuid) return false;

  const [firstname, ...rest] = lead.name.split(" ");
  const fields = [
    { name: "firstname", value: firstname },
    { name: "lastname", value: rest.join(" ") },
    { name: "email", value: lead.email },
    { name: "company", value: lead.company },
    { name: "phone", value: lead.phone },
    // Use the existing message field instead of assuming that new custom CRM
    // properties are already configured. Put the server-generated status first,
    // separately from the visitor's text. Never treat a phone number as consent.
    { name: "message", value: [
      "Intake consent record (server summary)",
      `SMS/calls: ${consentSummary(lead)}`,
      `Submitted at: ${lead.submittedAt}`,
      ...(lead.smsConsent ? [`Client-reported disclosure: ${lead.consentText}`] : []),
      "--- Visitor message ---",
      lead.message,
    ].join("\n") },
    // Custom properties — create these in HubSpot or remove if unused.
    { name: "company_size", value: lead.companySize },
    { name: "service_needed", value: lead.service },
    { name: "budget_range", value: lead.budget },
    { name: "timeline", value: lead.timeline },
  ].filter((f) => f.value);

  const res = await fetch(
    `https://api.hsforms.com/submissions/v3/integration/submit/${portalId}/${formGuid}`,
    {
      method: "POST",
      signal: AbortSignal.timeout(4000),
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields,
        context: { pageName: "Contact — B&B Global Services" },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`HubSpot failed: ${res.status}`);
  }
  return true;
}

/** Generic webhook (Zapier, Make, n8n, internal endpoint, etc.). */
async function postToWebhook(
  lead: Lead & { leadScore?: number; leadRating?: string }
): Promise<boolean> {
  const webhook = process.env.CONTACT_WEBHOOK_URL;
  if (!webhook) return false;

  // Lead payloads contain personal details. Reject insecure/malformed receiver
  // configuration before any network request; never put credentials in a URL.
  const destination = new URL(webhook);
  if (destination.protocol !== "https:" || destination.username ||
      destination.password || destination.hash) {
    throw new Error("Invalid webhook destination");
  }
  const token = process.env.CONTACT_WEBHOOK_TOKEN?.trim();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(webhook, {
    method: "POST",
    signal: AbortSignal.timeout(4000),
    redirect: "error",
    headers,
    body: JSON.stringify(lead),
  });
  if (!res.ok) {
    throw new Error(`Webhook failed: ${res.status}`);
  }
  // The receiver must persist before acknowledging, not merely accept HTTP.
  // A generic 200/202 from an automation trigger is not durable intake proof.
  const receipt = await res.json();
  if (receipt?.accepted !== true || typeof receipt.receiptId !== "string" ||
      !receipt.receiptId.trim()) {
    throw new Error("Webhook did not confirm durable acceptance");
  }
  return true;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
