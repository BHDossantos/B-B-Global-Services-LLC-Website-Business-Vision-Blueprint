import { assessmentQuestions, getTier, maxScore } from "@/lib/content/assessment";

export const intentOptions = [
  ["planning", "Planning a project in the next 90 days"],
  ["evaluating", "Evaluating options in the next 90 days"],
  ["later", "Interested, but not in the next 90 days"],
  ["exploring", "Just exploring"],
] as const;

const hints: Record<string, string> = {
  strategy: "Your answers suggest your technology priorities are not consistently translated into a roadmap the team can execute.",
  delivery: "Your answers suggest releases depend on manual steps or inconsistent checks.",
  cloud: "Your answers suggest gaps in how you manage cloud infrastructure, cost, or capacity.",
  security: "Your answers suggest security checks aren’t consistently built into the way changes go live.",
  reliability: "Your answers suggest the team may find out about reliability problems later than it needs to.",
  recovery: "Your answers suggest recovery may depend on a plan that isn’t fully tested in practice.",
  support: "Your answers suggest day-to-day IT support or onboarding still depends on reactive work.",
  ownership: "Your answers suggest some systems don’t have clear, documented owners after launch.",
};

export function assessmentFinding(answers: Record<string, number>) {
  const weakest = assessmentQuestions.reduce((a, q) => answers[q.id] < answers[a.id] ? q : a);
  return answers[weakest.id] === 3
    ? "You reported mature practices across the questionnaire, including clear and prioritized technology planning."
    : hints[weakest.id] ?? `Your answer points to room to strengthen ${weakest.pillar.toLowerCase()}.`;
}

export function buildAssessmentReport(answers: Record<string, number>) {
  const areas = assessmentQuestions.map(q => ({ id: q.id, pillar: q.pillar, serviceSlug: q.serviceSlug, score: answers[q.id] }));
  const total = areas.reduce((sum, q) => sum + q.score, 0);
  return { total, maxScore, percent: Math.round(total / maxScore * 100), tier: getTier(total), areas,
    focus: [...areas].sort((a, b) => a.score - b.score).slice(0, 3) };
}
export type AssessmentReport = ReturnType<typeof buildAssessmentReport>;
