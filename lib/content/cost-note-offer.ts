/**
 * The free written cost note offered after the Health Check, with the
 * €750 Cloud Cost and Reliability Check as the paid next step.
 *
 * Guardrails agreed by Livia and Jen (Handoff log, 1 Dec 2026):
 * - no promised turnaround and no savings figure until the first notes are timed;
 * - we ask for a redacted cost summary, never a raw export, passwords or access;
 * - one page, written by a person, capped at about 20 minutes of review.
 * If Bruno approves a turnaround promise, set `turnaround` below; it shows
 * only when non-empty.
 */
export const costNoteOffer = {
  eyebrow: "Want it in writing?",
  title: "Get a free one-page cost note",
  turnaround: "" as string,
  body:
    "Ask us about last month's cloud bill. If it's a fit, you share a summary with account numbers and names blacked out, Bruno reads it himself and sends you back one page: what your numbers show, one place money may be leaking, and one check your team can run this week at no cost.",
  steps: [
    {
      title: "You ask, we tell you what to send",
      text: "If it's a fit, we tell you what to redact and where to send a summary of last month's bill by service. Never passwords, access keys or console access.",
    },
    {
      title: "We read it",
      text: "A person reads it, not a tool. We take a small number each month so each one gets real attention.",
    },
    {
      title: "You get one page",
      text: "What we saw, one possible leak marked as unconfirmed, and one free check to run in-house.",
    },
  ],
  honesty:
    "It's a quick read, not an audit, so we don't put a savings number on it. Checking a possible leak properly is what the paid check is for.",
  nextStepTitle: "If the note finds something worth chasing",
  nextStep:
    "The 5-day Cloud Cost and Reliability Check (€750, fixed fee) verifies it in your real setup, estimates the cost where the evidence supports it, and gives you a fixed-price plan to fix what we find. The €750 is credited in full if you go on to the Production Reliability Sprint.",
  cta: "Ask about a free cost note",
  ctaNote:
    "Don't attach billing details to the booking form. We'll tell you what to redact and where to send it if you choose to proceed.",
  secondaryCta: "See what the €750 check includes",
  resultNudge:
    "Want a second opinion in writing first? Ask about a free one-page note on last month's cloud bill.",
} as const;
