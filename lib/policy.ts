export const switches = [
  "demo",
  "articles_login",
  "gaps_login",
  "restrictions",
  "payments",
  "pricing",
  "funding",
  "applications",
  "index_articles",
  "index_gaps",
  "ai_enabled",
  "fallback",
];
export const checks = [
  "Factual claims and source links checked",
  "Company claims and opinions distinguished",
  "Image and evidence rights confirmed",
  "No private details in previews, article copy or SEO",
  "Final story and linked opportunities reviewed",
];
export const statuses = [
  "Submitted",
  "Under review",
  "More information requested",
  "Ready for introduction",
  "Shared with investors",
  "Closed",
];
export const editorTabs = [
  "Analytics",
];
export const ownerTabs = [
  "Settings",
];
export const planNames = [
  "Free",
  "Plus",
  "Pro",
  "Elite",
  "Enterprise",
] as const;
export interface PaymentProvider {
  checkout(userId: string, plan: string, annual: boolean): Promise<URL>;
}
export function checkout(
  provider: PaymentProvider | undefined,
  settings: { demo: boolean; payments: boolean },
  user: string,
  plan: string,
  annual: boolean,
) {
  if (
    settings.demo ||
    !settings.payments ||
    !provider ||
    !["Plus", "Pro", "Elite"].includes(plan) ||
    (plan === "Elite" && !annual)
  )
    throw Error("Checkout unavailable");
  return provider.checkout(user, plan, annual);
}
