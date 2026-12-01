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
    "Send us last month's cloud cost summary with account numbers and names blacked out. Bruno reads it himself and sends you back one page: what your numbers show, one place money may be leaking, and one check your team can run this week at no cost.",
  steps: [
    {
      title: "You send a summary",
      text: "A screenshot or PDF of last month's bill broken down by service. Never passwords, access keys or console access.",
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
    "It's a quick read, not an audit, so we don't put a savings number on it. Confirming and sizing a leak is what the paid check is for.",
  nextStepTitle: "If the note finds something worth chasing",
  nextStep:
    "The 5-day Cloud Cost and Reliability Check (€750, fixed fee) confirms it, puts a euro figure on each leak and gives you a fixed-price plan to fix them. The €750 is credited in full if you go on to the Production Reliability Sprint.",
  cta: "Request my free cost note",
  secondaryCta: "See what the €750 check includes",
  resultNudge:
    "Want a second opinion in writing first? Send last month's cost summary, redacted, and we'll send back a free one-page note.",
} as const;
