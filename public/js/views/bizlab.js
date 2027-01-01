// Business Lab — opportunities, market research, competitors, pricing and plans, generated on request.
import { workspaceView } from "../sable/workspace.js";

const v = workspaceView({
  ws: "business", title: "Business Lab", icon: "bulb", tint: "gold", defaultTool: "ideas",
  lead: "Opportunities, research and plans — SABLE works on what you ask, when you ask.",
  emptyTitle: "No opportunities yet",
  emptyText: "Describe what you're looking for — a market, a budget, a skill you have — and press Generate. Results appear as cards you can research, compare and turn into projects.",
  placeholder: {
    default: "What should SABLE look into?",
    ideas: "e.g. Low-cost online businesses I could start in Cyprus with under £500",
    market: "e.g. The market for holiday-let cleaning in Paphos",
    competitors: "e.g. Competitors to a Greek-English menu translation app",
    pricing: "e.g. Pricing and startup costs for a mobile car-detailing service",
    plan: "e.g. A business plan for a villa-cleaning scheduling service",
  },
  examples: {
    ideas: ["Online businesses under £500 to start", "Services tourists in Cyprus would pay for", "AI tools small shops would buy"],
    market: ["Short-let property management in Cyprus", "Print-on-demand in 2027"],
    competitors: ["Language-learning apps for tourists", "Local food delivery apps"],
    pricing: ["A freelance video editing service", "A subscription meal-prep business"],
    plan: ["A mobile phone repair business", "A YouTube channel run as a business"],
  },
});
export const render = v.render, refresh = v.refresh;
