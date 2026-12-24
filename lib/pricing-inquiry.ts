// Stable English inquiry values; localized labels may change independently.
export const pricingOffers = ["Triage", "Audit", "Fractional Head of SRE"] as const;

export const pricingOfferSlugs = ["triage", "audit", "fractional-head-of-sre"] as const;

export function pricingInquiryHref(index: number): string {
  const slug = pricingOfferSlugs[index];
  return slug ? `/contact?service=${slug}` : "/contact";
}

export function pricingInquiryService(value: string): string | undefined {
  const index = pricingOfferSlugs.findIndex((slug) => slug === value);
  if (index >= 0) return pricingOffers[index];
  if (value === "€750 Cloud Cost and Reliability Check" || value === "cloud-cost-reliability-check") return pricingOffers[0];
  if (value === "Production Reliability Sprint" || value === "production-reliability-sprint") return pricingOffers[1];
  return pricingOffers.find((offer) => offer === value);
}
