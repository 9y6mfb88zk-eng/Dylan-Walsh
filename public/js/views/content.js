// Content Studio — ideas, research, titles and thumbnails, scripts, storyboards, production plans and a calendar.
import { workspaceView } from "../sable/workspace.js";

const v = workspaceView({
  ws: "content", title: "Content Studio", icon: "film", tint: "purple", defaultTool: "ideas", calendar: true,
  platforms: ["YouTube (long-form)", "Documentary", "YouTube Shorts", "TikTok"],
  lead: "From idea to script to publish date — on request, in your voice.",
  emptyTitle: "Your studio is ready",
  emptyText: "Give SABLE a topic or a channel idea and press Generate. Open any idea to write its script, storyboard or production plan, or put it on the calendar.",
  placeholder: {
    default: "What are you making?",
    ideas: "e.g. Documentary ideas about abandoned places in Cyprus",
    niche: "e.g. Faceless YouTube niches with low competition",
    competitors: "e.g. Channels doing travel documentaries about the Mediterranean",
    titles: "e.g. Titles and thumbnails for a video on the Kolossi Castle legend",
    calendar: "e.g. Four weeks of Shorts about everyday science",
    script: "e.g. A 10-minute script on why the Dead Sea is dying",
  },
  examples: {
    ideas: ["Mystery documentaries under 15 minutes", "Shorts explaining money for teenagers", "TikToks about life in Cyprus"],
    niche: ["Faceless channels with good ad rates", "History for gamers"],
    competitors: ["Mini-documentary channels", "Science Shorts creators"],
    titles: ["A video about the world's loneliest island"],
    calendar: ["Two uploads a week about ancient history"],
    script: ["A 60-second Short on how lighthouses work", "An 8-minute video on the Antikythera mechanism"],
  },
});
export const render = v.render, refresh = v.refresh;
