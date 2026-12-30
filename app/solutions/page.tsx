import { getLocale as readActiveLocale } from "@/lib/i18n";
import type { Metadata } from "next";
import type { Locale } from "@/lib/i18n/config";
import { PageHeader } from "@/components/PageHeader";
import { Section, Button } from "@/components/ui";
import { SolutionCard } from "@/components/cards";
import { CTABanner } from "@/components/CTABanner";
import { localizedSolutions } from "@/lib/content/i18n";
import { getMessages } from "@/lib/i18n";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Solutions Built Around Business Outcomes",
  description:
    "From building an app to modernizing technology, securing your business, supporting your workforce, preparing for disaster recovery, and scaling your team.",
};

const startingPoints = {
  en: {
    title: "Not sure where to start?",
    description: "Choose the next step that fits your situation.",
    explore: "Still exploring your options?",
    exploreDetail: "Answer eight questions to see an initial technology health score.",
    exploreLink: "Start the free health check",
    compare: "Already know you need help?",
    compareDetail: "Compare the published service options and fees before you decide.",
    compareLink: "View service options and pricing",
  },
  pt: {
    title: "Não sabe por onde começar?",
    description: "Escolha o próximo passo de acordo com sua situação.",
    explore: "Ainda está avaliando suas opções?",
    exploreDetail: "Responda a oito perguntas para ver uma avaliação inicial da sua tecnologia.",
    exploreLink: "Iniciar a avaliação gratuita",
    compare: "Já sabe que precisa de ajuda?",
    compareDetail: "Compare os serviços e preços publicados antes de decidir.",
    compareLink: "Ver serviços e preços",
  },
  es: {
    title: "¿No sabes por dónde empezar?",
    description: "Elige el siguiente paso según tu situación.",
    explore: "¿Todavía estás valorando tus opciones?",
    exploreDetail: "Responde a ocho preguntas para ver una evaluación inicial de tu tecnología.",
    exploreLink: "Empezar la evaluación gratuita",
    compare: "¿Ya sabes que necesitas ayuda?",
    compareDetail: "Compara los servicios y precios publicados antes de decidir.",
    compareLink: "Ver servicios y precios",
  },
  it: {
    title: "Non sai da dove iniziare?",
    description: "Scegli il prossimo passo in base alla tua situazione.",
    explore: "Stai ancora valutando le opzioni?",
    exploreDetail: "Rispondi a otto domande per una valutazione iniziale della tua tecnologia.",
    exploreLink: "Inizia la valutazione gratuita",
    compare: "Sai già che ti serve aiuto?",
    compareDetail: "Confronta i servizi e i prezzi pubblicati prima di decidere.",
    compareLink: "Vedi servizi e prezzi",
  },
} satisfies Record<Locale, Record<"title" | "description" | "explore" | "exploreDetail" | "exploreLink" | "compare" | "compareDetail" | "compareLink", string>>;

export default async function SolutionsPage() {
  const activeLocale = await readActiveLocale();
  const m = getMessages(activeLocale);
  const start = startingPoints[activeLocale];
  return (
    <>
      <PageHeader
        eyebrow={m.pages.solutions.eyebrow}
        title={m.pages.solutions.title}
        description={m.pages.solutions.description}
      >
        <Button href={siteConfig.bookingUrl} external>
          {m.cta.bookConsultation}
        </Button>
      </PageHeader>

      <Section>
        <section aria-labelledby="solution-starting-point" className="mb-12">
          <h2 id="solution-starting-point" className="text-2xl font-semibold">{start.title}</h2>
          <p className="mt-2">{start.description}</p>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="flex flex-col items-start gap-3 rounded-xl border p-6">
              <h3 className="text-lg font-semibold">{start.explore}</h3>
              <p>{start.exploreDetail}</p>
              <Button href="/assessment">{start.exploreLink}</Button>
            </div>
            <div className="flex flex-col items-start gap-3 rounded-xl border p-6">
              <h3 className="text-lg font-semibold">{start.compare}</h3>
              <p>{start.compareDetail}</p>
              <Button href="/pricing">{start.compareLink}</Button>
            </div>
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {localizedSolutions(activeLocale).map((solution) => (
            <SolutionCard key={solution.slug} solution={solution} />
          ))}
        </div>
      </Section>

      <CTABanner />
    </>
  );
}
