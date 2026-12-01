import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { Section, SectionHeading } from "@/components/ui";
import { AssessmentTool } from "@/components/AssessmentTool";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { costNoteOffer as o } from "@/lib/content/cost-note-offer";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Free Technology Health Check — Score Your Maturity in 2 Minutes",
  description:
    "Take the free B&B Global Services Technology Health Check. Score your strategy, software delivery, cloud, security, reliability, recovery, and support maturity — and get a recommended next step.",
};

const benefits = [
  { icon: "activity", text: "A maturity score across 8 key technology areas" },
  { icon: "chart", text: "A per-area breakdown showing your biggest gaps" },
  { icon: "compass", text: "A recommended next step tailored to your results" },
];

export default function AssessmentPage() {
  return (
    <>
      <PageHeader
        eyebrow="Free Technology Health Check"
        title="How Healthy Is Your Technology?"
        description="Answer 8 quick questions to score your technology maturity across strategy, delivery, cloud, security, reliability, recovery, and support. Takes about two minutes — get your results instantly."
      />

      <Section>
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
          <div className="lg:sticky lg:top-24">
            <SectionHeading eyebrow="What You'll Get" title="Instant, Actionable Results" />
            <ul className="mt-8 space-y-5">
              {benefits.map((b) => (
                <li key={b.text} className="flex items-start gap-3">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                    <Icon name={b.icon} className="h-5 w-5" />
                  </span>
                  <p className="pt-2 text-navy-700">{b.text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-8 rounded-xl border border-navy-100 bg-navy-50 p-5 text-sm leading-relaxed text-navy-600">
              Your score is instant. If you&apos;d like a person to look at your real numbers, ask for the{" "}
              <a href="#cost-note" className="font-semibold text-accent-600 hover:text-accent-700">
                free one-page cost note
              </a>{" "}
              below.
            </p>
          </div>

          <div>
            <AssessmentTool />
          </div>
        </div>
      </Section>

      <Section muted id="cost-note">
        <div className="mx-auto max-w-4xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent-600">{o.eyebrow}</p>
          <h2 className="mt-2 text-2xl font-bold text-navy-900 sm:text-3xl">{o.title}</h2>
          {o.turnaround && <p className="mt-2 text-sm font-semibold text-accent-700">{o.turnaround}</p>}
          <p className="mt-4 text-navy-700">{o.body}</p>
          <ol className="mt-8 grid gap-4 sm:grid-cols-3">
            {o.steps.map((s, i) => (
              <li key={s.title} className="rounded-xl border border-navy-100 bg-white p-5">
                <span className="text-sm font-semibold text-accent-600">{i + 1}</span>
                <p className="mt-1 font-semibold text-navy-900">{s.title}</p>
                <p className="mt-2 text-sm text-navy-600">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-navy-600">{o.honesty}</p>
          <div className="mt-8 rounded-xl bg-white p-6 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-wide text-navy-500">{o.nextStepTitle}</p>
            <p className="mt-2 text-navy-700">{o.nextStep}</p>
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href={siteConfig.bookingUrl}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent-500 px-6 py-3 text-base font-semibold text-white transition hover:bg-accent-600"
            >
              {o.cta} <Icon name="arrow" className="h-4 w-4" />
            </Link>
            <Link
              href="/pricing"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy-200 bg-white px-6 py-3 text-base font-semibold text-navy-800 transition hover:border-navy-400"
            >
              {o.secondaryCta}
            </Link>
          </div>
          <p className="mt-3 text-sm text-navy-500">{o.ctaNote}</p>
        </div>
      </Section>
    </>
  );
}
