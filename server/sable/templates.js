// Project types for the Creation Studio and their starter files. Every starter works and passes its own checks,
// so a project is deployable from its first version.
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const WEB = ["Brief and audience agreed", "First working version", "Checks passing", "Feedback from real users", "Published"];
export const TYPES = {
  website: { label: "Website", kind: "business", milestones: WEB },
  saas: { label: "SaaS product", kind: "business", milestones: ["Problem validated with customers", "Clickable prototype", "Core feature working", "First paying customer", "Published"] },
  ai_tool: { label: "AI tool", kind: "business", milestones: ["Problem validated with customers", "Prototype with sample data", "Core feature working", "Running cost per use measured", "Published"] },
  business_system: { label: "Business system", kind: "business", milestones: ["Current process mapped", "First working version", "Checks passing", "Trial with real data", "In use"] },
  digital_product: { label: "Digital product", kind: "business", milestones: ["Audience and promise agreed", "Outline", "First draft", "Reviewed", "On sale"] },
  browser_app: { label: "Browser app", kind: "personal", milestones: WEB },
  automation: { label: "Automation tool", kind: "personal", milestones: ["Manual steps written down", "Working script", "Checks passing", "In use"] },
  web_game: { label: "Browser game", kind: "creative", game: true, milestones: ["Design document", "Playable core loop", "Playtested by 5 people", "Polish and balance", "Published"] },
  pc_game: { label: "PC game", kind: "creative", game: true, milestones: ["Design document", "Playable core loop", "Playtested by 5 people", "Store page and trailer", "Packaged for Windows", "Published"] },
  mobile_game: { label: "Mobile game", kind: "creative", game: true, milestones: ["Design document", "Playable with one thumb", "Playtested by 5 people", "Polish and balance", "Published"] },
  roblox: { label: "Roblox experience", kind: "creative", game: true, milestones: ["Design document", "Core loop in Roblox Studio", "Playtested by 5 people", "Monetisation reviewed", "Published"] },
};

const css = `:root { color-scheme: light dark; --ink: #14181f; --muted: #5b6472; --paper: #fbfbf9; --line: #dfe2e6; --accent: #1f5fd6; }
@media (prefers-color-scheme: dark) { :root { --ink: #eceff4; --muted: #9aa4b2; --paper: #11151b; --line: #2a313b; --accent: #7fb0ff; } }
* { box-sizing: border-box; }
body { margin: 0; font: 17px/1.6 system-ui, sans-serif; color: var(--ink); background: var(--paper); }
main { max-width: 42rem; margin: 0 auto; padding: 3rem 1.25rem; }
h1 { font-size: clamp(1.8rem, 5vw, 2.6rem); line-height: 1.15; margin: 0 0 1rem; text-wrap: balance; }
p { color: var(--muted); }
form { display: flex; flex-wrap: wrap; gap: .5rem; margin: 1.5rem 0; }
input { flex: 1 1 14rem; font: inherit; padding: .6rem .75rem; border: 1px solid var(--line); border-radius: 6px; background: transparent; color: inherit; }
button { font: inherit; padding: .6rem 1rem; border: 0; border-radius: 6px; background: var(--accent); color: var(--paper); cursor: pointer; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
li { padding: .35rem 0; }
`;
const page = (title, body, script = "app.js") => `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
${body}
  <script type="module" src="${script}"></script>
</body>
</html>
`;
const ONLINE = "In SABLE: press Run checks, then open Publish. Only that version becomes public.\n\nSomewhere else: choose Download ZIP, unpack it, and upload every file to any web host that serves plain files. There is nothing to build or install. Open the address on a phone afterwards and try it once.";
const readme = (title, goal, how, online = ONLINE) => `# ${title}\n\n${goal || "Describe what this is for and who it helps."}\n\n## How it works\n\n${how}\n\n## Putting it online\n\n${online}\n\n## Tests\n\nFiles ending in \`.test.mjs\` run in SABLE's sandbox when you press Run checks. They can read this project's files and nothing else, and have no network access.\n`;

export function starter(type, { title, goal }) {
  if (type === "digital_product") return {
    "README.md": readme(title, goal, "The product is written in `product.md`. Edit it here, then export the project.", "Choose Download ZIP, turn `product.md` into the format you will sell, such as a PDF, and add it to a shop that delivers files. SABLE doesn't sell it for you."),
    "product.md": `# ${title}\n\n${goal || "One sentence on the result the buyer gets."}\n\n## Who it's for\n\n## What they'll be able to do\n\n## Contents\n\n1. \n2. \n3. \n`,
  };
  if (type === "roblox") return {
    "README.md": readme(title, goal, "Luau scripts for Roblox Studio. `src/server` goes in ServerScriptService, `src/shared` in ReplicatedStorage and `src/client` in StarterPlayerScripts. SABLE can't run Luau, so test it in Roblox Studio with Play.", "Choose Download ZIP and unpack it. Start Rojo (a free tool) in that folder and connect to it from the Rojo plugin in Roblox Studio, or copy each script into the place named above. Playtest with Play, then choose File, Publish to Roblox. That uses your own Roblox account; SABLE never signs in to it."),
    "default.project.json": `${JSON.stringify({ name: title, tree: { $className: "DataModel", ReplicatedStorage: { Shared: { $path: "src/shared" } }, ServerScriptService: { Server: { $path: "src/server" } }, StarterPlayer: { StarterPlayerScripts: { Client: { $path: "src/client" } } } } }, null, 2)}\n`,
    "src/shared/Config.luau": "--!strict\n-- Settings used by both the server and the players' devices.\nreturn {\n\tRoundSeconds = 120,\n\tIntermissionSeconds = 15,\n\tCoinsPerPickup = 5,\n}\n",
    "src/server/Leaderstats.server.luau": "--!strict\n-- Gives every player a Coins total. Only the server changes it, so players can't edit their own score.\nlocal Players = game:GetService(\"Players\")\n\nlocal function onJoin(player: Player)\n\tlocal stats = Instance.new(\"Folder\")\n\tstats.Name = \"leaderstats\"\n\tlocal coins = Instance.new(\"IntValue\")\n\tcoins.Name = \"Coins\"\n\tcoins.Parent = stats\n\tstats.Parent = player\nend\n\nPlayers.PlayerAdded:Connect(onJoin)\nfor _, player in Players:GetPlayers() do\n\tonJoin(player)\nend\n",
    "src/client/Hud.client.luau": "--!strict\n-- Shows the player's Coins and keeps the number up to date.\nlocal Players = game:GetService(\"Players\")\nlocal player = Players.LocalPlayer\nlocal coins = player:WaitForChild(\"leaderstats\"):WaitForChild(\"Coins\") :: IntValue\n\nlocal gui = Instance.new(\"ScreenGui\")\ngui.ResetOnSpawn = false\nlocal label = Instance.new(\"TextLabel\")\nlabel.Size = UDim2.fromOffset(180, 40)\nlabel.Position = UDim2.fromOffset(16, 16)\nlabel.Parent = gui\ngui.Parent = player:WaitForChild(\"PlayerGui\")\n\nlocal function update()\n\tlabel.Text = `Coins: {coins.Value}`\nend\ncoins.Changed:Connect(update)\nupdate()\n",
  };
  if (type === "automation") return {
    "README.md": readme(title, goal, "`transform.mjs` holds the work as plain functions. `cli.mjs` reads a CSV file and prints the result: `node cli.mjs input.csv`.", "This runs on a computer with Node.js, not on a web page. Download the ZIP, unpack it, and run the command above in that folder."),
    "transform.mjs": "/** Parse simple CSV text (with quoted fields) into rows of strings. */\nexport function parseCsv(text) {\n  const rows = [[\"\"]];\n  let quoted = false;\n  for (let i = 0; i < text.length; i++) {\n    const c = text[i], row = rows.at(-1);\n    if (quoted) {\n      if (c === '\"' && text[i + 1] === '\"') { row[row.length - 1] += '\"'; i++; }\n      else if (c === '\"') quoted = false;\n      else row[row.length - 1] += c;\n    } else if (c === '\"') quoted = true;\n    else if (c === \",\") row.push(\"\");\n    else if (c === \"\\n\") rows.push([\"\"]);\n    else if (c !== \"\\r\") row[row.length - 1] += c;\n  }\n  return rows.filter((r) => r.length > 1 || r[0] !== \"\");\n}\n\n/** Rows as objects, using the first row as names. */\nexport function toRecords(text) {\n  const [head = [], ...rows] = parseCsv(text);\n  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? \"\"])));\n}\n",
    "cli.mjs": "import { readFileSync } from \"node:fs\";\nimport { toRecords } from \"./transform.mjs\";\n\nconst file = process.argv[2];\nif (!file) {\n  console.error(\"Usage: node cli.mjs input.csv\");\n  process.exit(1);\n}\nconsole.log(JSON.stringify(toRecords(readFileSync(file, \"utf8\")), null, 2));\n",
    "tests/transform.test.mjs": "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { toRecords } from \"../transform.mjs\";\n\ntest(\"reads names and values, including quoted commas and quotes\", () => {\n  assert.deepEqual(toRecords('name,note\\nAda,\"Hello, \"\"you\"\"\"\\n'), [{ name: \"Ada\", note: 'Hello, \"you\"' }]);\n});\ntest(\"an empty file gives no records\", () => {\n  assert.deepEqual(toRecords(\"\"), []);\n});\n",
  };
  if (["web_game", "pc_game", "mobile_game"].includes(type)) return {
    "README.md": readme(title, goal, ({ pc_game: "This version runs in a browser window on a PC. Selling it as a Windows program (on Steam, for example) needs a wrapper such as Electron, which SABLE doesn't build.\n\n", mobile_game: "This version runs in a phone's browser and can be added to the Home Screen. An App Store or Google Play release needs a native wrapper and a developer account, which SABLE doesn't provide.\n\n" }[type] || "") + "Catch the falling lights. Move with the arrow keys, A and D, or by dragging. `engine.js` holds the rules, `app.js` draws them."),
    "index.html": page(title, `  <main>\n    <h1>${esc(title)}</h1>\n    <canvas id="game" width="480" height="640" tabindex="0" aria-label="Game area. Move with the arrow keys."></canvas>\n    <p id="status" role="status">Press Space or tap to start.</p>\n  </main>`),
    "styles.css": css + "main { text-align: center; }\ncanvas { width: min(100%, 24rem); height: auto; border: 1px solid var(--line); border-radius: 8px; background: #0b1020; touch-action: none; }\n",
    "engine.js": "// The rules of the game, with no drawing or input, so they can be tested.\nexport const W = 480, H = 640;\n\nexport function newGame() {\n  return { x: W / 2, score: 0, lives: 3, lights: [], wait: 0, over: false };\n}\n\n/** Move the game on by dt seconds. move is -1, 0 or 1; random returns 0–1. */\nexport function step(g, dt, move, random = Math.random) {\n  if (g.over) return g;\n  const speed = 140 + g.score * 6;\n  const x = Math.max(40, Math.min(W - 40, g.x + move * 380 * dt));\n  let { score, lives, wait } = g;\n  let lights = g.lights.map((l) => ({ ...l, y: l.y + speed * dt }));\n  wait -= dt;\n  if (wait <= 0) {\n    lights.push({ x: 30 + random() * (W - 60), y: -10 });\n    wait = Math.max(0.35, 1.1 - score * 0.02);\n  }\n  lights = lights.filter((l) => {\n    if (l.y >= H - 40 && l.y <= H - 10 && Math.abs(l.x - x) < 46) { score++; return false; }\n    if (l.y > H) { lives--; return false; }\n    return true;\n  });\n  return { x, score, lives, wait, lights, over: lives <= 0 };\n}\n",
    "app.js": "import { newGame, step, W, H } from \"./engine.js\";\n\nconst canvas = document.querySelector(\"#game\"), c = canvas.getContext(\"2d\"), status = document.querySelector(\"#status\");\nconst keys = new Set();\nlet game = newGame(), playing = false, last = 0, dragX = null;\n\nfunction draw() {\n  c.clearRect(0, 0, W, H);\n  c.fillStyle = \"#ffd166\";\n  for (const l of game.lights) { c.beginPath(); c.arc(l.x, l.y, 10, 0, Math.PI * 2); c.fill(); }\n  c.fillStyle = \"#8ecbff\";\n  c.fillRect(game.x - 40, H - 34, 80, 12);\n  c.font = \"18px system-ui\";\n  c.fillText(`Score ${game.score}`, 16, 28);\n  c.fillText(`Lives ${Math.max(0, game.lives)}`, W - 86, 28);\n}\nfunction frame(now) {\n  if (!playing) return;\n  const dt = Math.min(0.05, (now - last) / 1000);\n  last = now;\n  let move = (keys.has(\"ArrowRight\") || keys.has(\"d\") ? 1 : 0) - (keys.has(\"ArrowLeft\") || keys.has(\"a\") ? 1 : 0);\n  if (dragX !== null && Math.abs(dragX - game.x) > 6) move = Math.sign(dragX - game.x);\n  game = step(game, dt, move);\n  draw();\n  if (game.over) { playing = false; status.textContent = `Game over. You scored ${game.score}. Press Space or tap to play again.`; return; }\n  requestAnimationFrame(frame);\n}\nfunction start() {\n  if (playing) return;\n  game = newGame(); playing = true; last = performance.now();\n  status.textContent = \"Catch the lights.\";\n  requestAnimationFrame(frame);\n}\nconst key = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);\naddEventListener(\"keydown\", (e) => { if (e.code === \"Space\") { e.preventDefault(); start(); } keys.add(key(e)); });\naddEventListener(\"keyup\", (e) => keys.delete(key(e)));\nconst toX = (e) => ((e.clientX - canvas.getBoundingClientRect().left) / canvas.clientWidth) * W;\ncanvas.addEventListener(\"pointerdown\", (e) => { start(); dragX = toX(e); });\ncanvas.addEventListener(\"pointermove\", (e) => { if (dragX !== null) dragX = toX(e); });\naddEventListener(\"pointerup\", () => { dragX = null; });\ndraw();\n",
    "tests/engine.test.mjs": "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { newGame, step, W, H } from \"../engine.js\";\n\ntest(\"catching a light scores a point\", () => {\n  const g = { ...newGame(), wait: 9, lights: [{ x: W / 2, y: H - 41 }] };\n  assert.equal(step(g, 0.05, 0).score, 1);\n});\ntest(\"missing a light costs a life, and the last life ends the game\", () => {\n  const g = { ...newGame(), wait: 9, lives: 1, lights: [{ x: 30, y: H }] };\n  const next = step(g, 0.05, 0);\n  assert.equal(next.lives, 0);\n  assert.equal(next.over, true);\n});\ntest(\"the player can't leave the screen\", () => {\n  let g = { ...newGame(), wait: 99 };\n  for (let i = 0; i < 100; i++) g = step(g, 0.05, -1);\n  assert.equal(g.x, 40);\n});\n",
    "package.json": "{\n  \"type\": \"module\",\n  \"private\": true\n}\n",
  };
  // Websites, SaaS, AI tools, business systems and browser apps start from the same small, tested web app.
  return {
    "README.md": readme(title, goal, "A small web app with no build step. `model.js` holds the rules as plain functions, `app.js` connects them to the page. Data stays in memory: add storage when the product needs it."),
    "index.html": page(title, `  <main>\n    <h1>${esc(title)}</h1>\n    <p>${esc(goal) || "Say what this does for the person reading, in one sentence."}</p>\n    <form id="add">\n      <input id="text" name="text" aria-label="New item" placeholder="Add an item" autocomplete="off" required maxlength="120">\n      <button>Add</button>\n    </form>\n    <p id="count" role="status"></p>\n    <ul id="items"></ul>\n  </main>`),
    "styles.css": css,
    "model.js": "// The rules, with no page code, so they can be tested.\nexport function addItem(items, text) {\n  const clean = String(text).trim().replace(/\\s+/g, \" \");\n  if (!clean) return items;\n  if (items.some((i) => i.toLowerCase() === clean.toLowerCase())) return items;\n  return [...items, clean];\n}\n\nexport function describe(items) {\n  if (!items.length) return \"Nothing here yet.\";\n  return items.length === 1 ? \"1 item\" : `${items.length} items`;\n}\n",
    "app.js": "import { addItem, describe } from \"./model.js\";\n\nlet items = [];\nconst list = document.querySelector(\"#items\"), count = document.querySelector(\"#count\"), form = document.querySelector(\"#add\");\n\nfunction draw() {\n  list.replaceChildren(...items.map((text) => {\n    const li = document.createElement(\"li\");\n    li.textContent = text;\n    return li;\n  }));\n  count.textContent = describe(items);\n}\nform.addEventListener(\"submit\", (e) => {\n  e.preventDefault();\n  items = addItem(items, form.elements.text.value);\n  form.reset();\n  draw();\n});\ndraw();\n",
    "tests/model.test.mjs": "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { addItem, describe } from \"../model.js\";\n\ntest(\"adds tidy text and ignores blanks and repeats\", () => {\n  assert.deepEqual(addItem([], \"  Two   words \"), [\"Two words\"]);\n  assert.deepEqual(addItem([\"Milk\"], \"milk\"), [\"Milk\"]);\n  assert.deepEqual(addItem([\"Milk\"], \"   \"), [\"Milk\"]);\n});\ntest(\"describes the list\", () => {\n  assert.equal(describe([]), \"Nothing here yet.\");\n  assert.equal(describe([\"a\"]), \"1 item\");\n  assert.equal(describe([\"a\", \"b\"]), \"2 items\");\n});\n",
    "package.json": "{\n  \"type\": \"module\",\n  \"private\": true\n}\n",
  };
}
