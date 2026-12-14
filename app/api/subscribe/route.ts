import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/rateLimit";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Best-effort per-IP limit: 5 sign-ups per 10 minutes per instance. */
const SUBSCRIBE_LIMIT = 5;
const SUBSCRIBE_WINDOW_MS = 10 * 60 * 1000;

/**
 * Lightweight newsletter / top-of-funnel capture. Validates the email and
 * fans it out to the same destinations as the contact form so no interested
 * visitor is lost. All integrations are optional (see .env.example).
 */
export async function POST(request: Request) {
  if (rateLimited(request, "subscribe", SUBSCRIBE_LIMIT, SUBSCRIBE_WINDOW_MS)) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": "600" } }
    );
  }

  let data: { email?: string; source?: string; company_website?: string };
  try {
    data = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!data || typeof data !== "object" || Array.isArray(data) ||
      (data.email !== undefined && typeof data.email !== "string") ||
      (data.source !== undefined && typeof data.source !== "string")) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Honeypot — silently accept bots.
  if (data.company_website) return NextResponse.json({ ok: true });

  if (!data.email?.trim() || data.email.length > 320 || !EMAIL_RE.test(data.email)) {
    return NextResponse.json({ error: "Please enter a valid email." }, { status: 422 });
  }

  const record = {
    email: data.email.trim(),
    source: (data.source || "newsletter").slice(0, 60),
    type: "subscriber",
    submittedAt: new Date().toISOString(),
  };

  const results = await Promise.allSettled([emailNotify(record), webhook(record), hubspot(record)]);
  // Only tell the visitor they're subscribed if at least one destination
  // confirmed it; otherwise the address would be silently lost.
  const accepted = results.some((r) => r.status === "fulfilled" && r.value === true);
  if (!accepted) {
    console.error("subscribe.destination_unconfirmed");
    return NextResponse.json(
      { error: "We couldn't save your subscription right now. Please try again later." },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true });
}

async function emailNotify(r: { email: string; source: string; submittedAt: string }): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL;
  if (!apiKey || !to || !from) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: to.split(",").map((e) => e.trim()),
      reply_to: r.email,
      subject: `New subscriber — ${r.email}`,
      html: `<p>New newsletter subscriber.</p><p><b>Email:</b> ${escapeHtml(r.email)}<br/><b>Source:</b> ${escapeHtml(r.source)}<br/><b>When:</b> ${r.submittedAt}</p>`,
    }),
  });
  return res.ok;
}

async function webhook(r: object): Promise<boolean> {
  const url = process.env.CONTACT_WEBHOOK_URL;
  if (!url) return false;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(r),
  });
  return res.ok;
}

async function hubspot(r: { email: string }): Promise<boolean> {
  const portalId = process.env.HUBSPOT_PORTAL_ID;
  const formGuid = process.env.HUBSPOT_NEWSLETTER_FORM_GUID || process.env.HUBSPOT_FORM_GUID;
  if (!portalId || !formGuid) return false;
  const res = await fetch(
    `https://api.hsforms.com/submissions/v3/integration/submit/${portalId}/${formGuid}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: [{ name: "email", value: r.email }] }),
    }
  );
  return res.ok;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
