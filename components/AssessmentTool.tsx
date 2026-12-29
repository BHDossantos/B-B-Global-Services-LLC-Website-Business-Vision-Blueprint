"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "./Icon";
import { cn } from "./ui";
import { assessmentQuestions, noFocusGapsMessage } from "@/lib/content/assessment";
import { assessmentFinding, intentOptions, type AssessmentReport } from "@/lib/assessmentReport";
import { getService } from "@/lib/content/services";
import { siteConfig } from "@/lib/siteConfig";

type Phase = "questions" | "capture" | "result";
type ReportEmail = "accepted" | "unconfirmed" | "not_configured";
type Submission = {
  answers: Record<string, number>; email: string; company: string; intent: string;
  callback: boolean; phone?: string; website: string;
};

const inputClass =
  "mt-1.5 w-full rounded-lg border border-navy-200 bg-white px-3.5 py-2.5 text-sm text-navy-900 shadow-sm transition placeholder:text-navy-400 focus:border-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-100";

export function AssessmentTool() {
  const [phase, setPhase] = useState<Phase>("questions");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [callback, setCallback] = useState(false);
  const [report, setReport] = useState<AssessmentReport | null>(null);
  const [emailed, setEmailed] = useState<ReportEmail | null>(null);
  const [last, setLast] = useState<Submission | null>(null);
  const current = assessmentQuestions[step];
  const progress = Math.round((step / assessmentQuestions.length) * 100);

  function choose(score: number) {
    setAnswers({ ...answers, [current.id]: score });
    if (step < assessmentQuestions.length - 1) setStep(step + 1);
    else setPhase("capture");
  }

  async function submit(input: Submission) {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/assessment-report", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.report) throw new Error(body.error || "We couldn’t confirm your request. Please try again.");
      setReport(body.report);
      setEmailed(body.reportEmail);
      setLast(body.reportEmail === "accepted" ? null : input);
      setPhase("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCapture(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await submit({ answers, email: String(form.get("email") || ""), company: String(form.get("company") || ""),
      intent: String(form.get("intent") || ""), callback,
      ...(callback ? { phone: String(form.get("phone") || "") } : {}),
      website: String(form.get("website") || "") });
  }

  // ── Questions ──────────────────────────────────────────────
  if (phase === "questions") {
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between text-sm text-navy-500">
          <span className="font-semibold text-accent-600">{current.pillar}</span>
          <span>
            Question {step + 1} of {assessmentQuestions.length}
          </span>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent-400 to-electric-500 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>

        <h2 className="mt-6 text-xl font-semibold text-navy-900">
          {current.question}
        </h2>

        <div className="mt-5 space-y-3">
          {current.options.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => choose(opt.score)}
              className="flex w-full items-center justify-between gap-4 rounded-xl border border-navy-200 bg-white px-4 py-3.5 text-left text-sm font-medium text-navy-800 transition hover:border-accent-400 hover:bg-accent-50"
            >
              {opt.label}
              <Icon name="arrow" className="h-4 w-4 flex-none text-navy-300" />
            </button>
          ))}
        </div>

        {step > 0 && (
          <button
            type="button"
            onClick={() => setStep(step - 1)}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-800"
          >
            <Icon name="arrow" className="h-4 w-4 rotate-180" /> Back
          </button>
        )}
      </div>
    );
  }

  if (phase === "capture") {
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-accent-700">One finding from your answers</p>
        <h2 className="mt-3 text-2xl font-bold text-navy-900">{assessmentFinding(answers)}</h2>
        <p className="mt-3 text-sm text-navy-600">
          Enter your email and company name to see your full report and get a private email copy.
          Personal and work email addresses are both welcome.
        </p>
        <form onSubmit={handleCapture} className="mt-6 space-y-4">
          <div hidden aria-hidden="true">
            <label htmlFor="assessment-website">Website</label>
            <input id="assessment-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="assessment-email" className="block text-sm font-medium text-navy-800">Email (required)</label>
            <input id="assessment-email" name="email" type="email" autoComplete="email" required maxLength={254} className={inputClass} />
          </div>
          <div>
            <label htmlFor="assessment-company" className="block text-sm font-medium text-navy-800">Company name (required)</label>
            <input id="assessment-company" name="company" autoComplete="organization" required maxLength={160} className={inputClass} />
          </div>
          <div>
            <label htmlFor="assessment-intent" className="block text-sm font-medium text-navy-800">Are you planning any technology changes in the next 90 days?</label>
            <select id="assessment-intent" name="intent" defaultValue="" className={inputClass}>
              <option value="">Prefer not to answer</option>
              {intentOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <label className="flex items-start gap-2 text-sm text-navy-800">
            <input type="checkbox" name="callback" checked={callback} onChange={e => setCallback(e.currentTarget.checked)} />
            I’d like B&B to call me about this assessment.
          </label>
          {callback && (
            <div>
              <label htmlFor="assessment-phone" className="block text-sm font-medium text-navy-800">Callback phone number (required for a callback)</label>
              <input id="assessment-phone" name="phone" type="tel" autoComplete="tel" required maxLength={32} className={inputClass} />
            </div>
          )}
          <p className="text-xs text-navy-600">B&B receives your assessment request and uses your email to send this report. We’ll call only if you ask. No texts or newsletter subscription. <Link href="/privacy" className="underline">Privacy policy</Link></p>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-lg bg-accent-500 px-6 py-3 font-semibold text-white disabled:opacity-70">
            {submitting ? "Preparing your report…" : "Get my full report"}
          </button>
          <button type="button" disabled={submitting} onClick={() => { setError(""); setPhase("questions"); }} className="block text-sm font-semibold text-accent-600">Back to my answers</button>
        </form>
      </div>
    );
  }

  // ── Result ─────────────────────────────────────────────────
  if (!report) return null;
  const { total, maxScore, percent, tier } = report;
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col items-center text-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <svg className="h-36 w-36 -rotate-90" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="52" fill="none" stroke="#e2e8f0" strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="#1ec8c8"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 52}
              strokeDashoffset={2 * Math.PI * 52 * (1 - percent / 100)}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="text-3xl font-bold text-navy-900">{percent}%</span>
            <span className="text-xs font-medium text-navy-500">{total}/{maxScore}</span>
          </div>
        </div>
        <span className="mt-4 inline-block rounded-full bg-accent-50 px-3 py-1 text-sm font-semibold text-accent-700">
          {tier.label}
        </span>
        <h2 className="mt-3 text-2xl font-bold text-navy-900">{tier.headline}</h2>
        <p className="mt-3 max-w-xl text-navy-600">{tier.summary}</p>
      </div>

      <div className="mt-8 border-t border-navy-100 pt-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-navy-500">
          Your maturity by area
        </h3>
        <ul className="mt-4 space-y-3">
          {report.areas.map((q) => {
            const score = q.score;
            return (
              <li key={q.id} className="flex items-center gap-3">
                <span className="w-44 flex-none text-sm text-navy-700">{q.pillar}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-navy-100">
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      score <= 1 ? "bg-gold-500" : score === 2 ? "bg-electric-500" : "bg-accent-500"
                    )}
                    style={{ width: `${(score / 3) * 100}%` }}
                  />
                </span>
                <span className="w-10 flex-none text-right text-sm font-medium text-navy-600">
                  {score}/3
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-8 rounded-xl bg-navy-50 p-5">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-accent-600">
          Recommended focus areas
        </h3>
        {report.focus.length === 0 && (
          <p className="mt-3 text-sm text-navy-700">{noFocusGapsMessage}</p>
        )}
        <ul className="mt-3 space-y-2">
          {report.focus.map((q) => {
            const svc = getService(q.serviceSlug);
            return (
              <li key={q.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-navy-700">{q.pillar}</span>
                {svc && (
                  <Link href={`/services/${svc.slug}`} className="font-semibold text-accent-600 hover:text-accent-700">
                    {svc.title} →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-8 rounded-xl bg-accent-50 p-5">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent-700">Recommended next step</p>
        <p className="mt-2 text-base font-semibold text-navy-900">{tier.recommendedOffer}</p>
        {tier.recommendedOffer.includes("€750") && (
        <p className="mt-1 text-sm text-navy-600">
          The fixed-fee 5-day check looks first at the weakest areas above and gives you a euro estimate for each
          leak. Its €750 is credited in full if you go on to the €4,500 Production Reliability Sprint.
        </p>
        )}
      </div>

      <div className="mt-8 rounded-xl border border-navy-200 p-5">
        <p className="text-sm text-navy-600">These results are based on your answers, not an independent audit.</p>
        {emailed === "accepted" ? (
          <p role="status" className="mt-3 font-semibold text-accent-700">Your report was queued for email. Check your inbox.</p>
        ) : (
          <div className="mt-3">
            <p role="status" className="text-sm text-navy-600">{error || "Your report is available here, but we couldn’t confirm the email was queued."}</p>
            <button type="button" disabled={submitting} onClick={() => { if (last) void submit(last); }}
              className="mt-2 font-semibold text-accent-600">{submitting ? "Retrying…" : "Retry sending the email copy"}</button>
          </div>
        )}
        <button type="button" disabled={submitting} onClick={() => {
          setStep(0); setAnswers({}); setReport(null); setEmailed(null); setLast(null); setError(""); setCallback(false); setPhase("questions");
        }} className="mt-3 block text-sm text-navy-600 underline">Start a new assessment</button>
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          href={siteConfig.bookingUrl}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-accent-500 px-6 py-3 text-base font-semibold text-white transition hover:bg-accent-600"
        >
          Book a 20-minute call <Icon name="arrow" className="h-4 w-4" />
        </Link>
        <Link
          href="/pricing"
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-navy-200 px-6 py-3 text-base font-semibold text-navy-800 transition hover:border-navy-400 hover:bg-navy-50"
        >
          See what the check includes
        </Link>
      </div>
    </div>
  );
}


