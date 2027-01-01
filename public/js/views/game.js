// Game Studio — concepts, mechanics, progression, monetisation, characters, design documents and starter code.
import { workspaceView } from "../sable/workspace.js";

const v = workspaceView({
  ws: "game", title: "Game Studio", icon: "game", tint: "blue", defaultTool: "concepts",
  platforms: ["Roblox", "Indie PC", "Browser", "Mobile"],
  lead: "Concepts to design documents to starter code — for Roblox, PC, browser and mobile.",
  emptyTitle: "Nothing on the drawing board yet",
  emptyText: "Pick a platform, describe the kind of game you want to make and press Generate. Open a concept to build its mechanics, characters, GDD, development plan or starter code.",
  placeholder: {
    default: "What kind of game?",
    concepts: "e.g. A co-op Roblox game about running a harbour",
    monetisation: "e.g. Fair ways to monetise a Roblox obby",
  },
  examples: {
    concepts: ["A cosy Roblox fishing tycoon", "A one-button browser game", "A short horror game for PC", "A puzzle game for phones"],
    monetisation: ["A Roblox simulator game", "A premium indie roguelike"],
  },
});
export const render = v.render, refresh = v.refresh;
