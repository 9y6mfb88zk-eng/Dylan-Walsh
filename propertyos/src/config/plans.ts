/**
 * Plans, prices and limits. Change them here and the website, limits and checkout all follow.
 * Prices are in pounds, before VAT, and must match the prices set up in Stripe.
 */
export interface Plan {
  id: string;
  name: string;
  monthly: number;
  yearly: number;
  properties: number;
  members: number;
  features: string[];
  main?: boolean;
}

export const PLANS: Plan[] = [
  { id: "starter", name: "Starter", monthly: 12, yearly: 120, properties: 5, members: 1, features: ["Maintenance cases and invoices", "Tenant and contractor portals", "Certificate reminders"] },
  { id: "portfolio", name: "Portfolio", monthly: 29, yearly: 290, properties: 25, members: 3, features: ["Everything in Starter", "3 people on your team", "Room for 25 properties"], main: true },
  { id: "professional", name: "Professional", monthly: 59, yearly: 590, properties: 100, members: 10, features: ["Everything in Portfolio", "10 people on your team", "Room for 100 properties"] },
];

export const TRIAL_DAYS = 30;
/** What a trial includes. */
export const TRIAL_PLAN = "portfolio";
export const planOf = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[0];
export type Interval = "month" | "year";

/** Environment variable that holds the Stripe price, for example STRIPE_PRICE_STARTER_MONTH. */
export const priceVariable = (plan: string, interval: Interval) => `STRIPE_PRICE_${plan.toUpperCase()}_${interval.toUpperCase()}`;
