# Costs

**You can use SABLE for nothing.** The program is free, and everyday conversation runs on your own computer. Claude and cloud voices are optional. SABLE never buys credit, never starts a subscription and never switches from free to paid by itself.

**Spent building this version: £0.** Development and tests used stand-ins for Claude and for the local AI. Nothing was bought and no hosting was started.

## Free

| Item | What SABLE uses it for | Good to know |
|---|---|---|
| Ollama and the model you pick | Everyday conversation, ideas, briefings, summaries, drafts, proposals, reading text documents | No account and no charge. A model is 1.4 to 9.3 GB to download. It uses your computer's memory and electricity |
| Speech recognition (Parakeet) | Understanding you | Comes with the Windows app, runs on your computer |
| SABLE's own voice (Piper) | Speaking | Comes with the Windows app, runs on your computer |
| Wake word | Hearing "Hey SABLE" or "Hey JARVIS" | Runs on your computer |
| Tasks, reminders, alarms, notes, projects, invoices, trading practice | — | No AI and no outside service |
| Coinbase, European Central Bank (through Frankfurter) | Bitcoin and currency prices | Public, no key |
| Open-Meteo | Weather | Public, no key |
| Flight, world event, satellite, space weather and map sources | Mission Control | Public, no key. Some give more with a free key: [`docs/operations.md`](docs/operations.md), [`docs/global-operations.md`](docs/global-operations.md) |
| Google Calendar, Monzo (read only) | Your calendar and bank, if you connect them | SABLE only uses their free access |
| Tailscale | Reaching SABLE from your iPhone | Free for personal use |
| Home Assistant | Smart home, if you have it | Runs on your own equipment |

## Paid, and always optional

Prices belong to the companies that charge them and can change. **Check before buying.**

| Service | You pay for | When SABLE uses it | What limits it |
|---|---|---|---|
| **Claude API** (Anthropic) | Each request, by its length. Web searches are extra: $10 per 1,000 | Only when you ask for it or press a button that needs it: web research, specialist agents, reading PDFs, or a fuller answer | SABLE asks first and shows the most it can cost. The daily, monthly and per-task limits below also apply |
| **ElevenLabs voice** | Each character spoken. It has a free tier | Only if you add a key **and** either allow paid voices in AI & costs, or pick ElevenLabs yourself in Settings → Voice & conversation | Not counted in SABLE's limits. Set a limit in your ElevenLabs account |
| **OpenAI voice** | Speech produced | As above, with OpenAI | Not counted in SABLE's limits. Set a limit in your OpenAI account |
| **OpenAI transcription** | Each minute listened to | Only if you add a key, allow paid voices, and the free recognition isn't available or fails | As above |
| **OpenAI memory search** | Text indexed | Only if you add a key and allow paid voices and memory search | As above |
| **Hosted server** (Render or similar) | About $7 a month | Never by itself. Only if you decide SABLE must work while your computer is off | You choose the plan. Nothing is hosted now |
| Code-signing certificate | A yearly fee | Not used. It would remove the Windows warning | — |
| Apple Developer account | $99 a year | Not used. It is only for an App Store app, which doesn't exist | — |

## Limits you control

They are in **AI & costs → Spending**. They cover Claude only.

| Limit | Default |
|---|---|
| Everything, per day | £5 |
| Everything, per month | £30 |
| Background agents, per day | £5 (part of the daily £5) |
| One agent task | £2 |
| One web research report | £1 |
| One research dossier (Blackbox) | £1.50 |
| Ask before spending more than | £0.00, so it asks every time |
| Scheduled tasks may use Claude without asking | Off |

How they work:

- **Asking comes first.** You see what the request is for and the most it can cost. Nothing has been sent at that point. One yes covers one request, for 15 minutes. A yes to a background task covers that task, up to its own limit.
- **Limits come before a yes.** A request that could pass a limit isn't sent, even if you agreed to it. The free AI carries on.
- **You can set an amount below which SABLE needn't ask**, up to £5. It only counts when you have chosen "Claude API" or "Automatic hybrid".
- **If your Claude credit runs out**, SABLE says so and answers with the free AI if it is ready.
- Set a matching limit in the Anthropic Console too. It is the only one that applies outside SABLE.

## Claude prices used

US dollars per million tokens (a token is about three quarters of a word), checked December 2026 (`server/sable/usage.js`). Check before buying.

| Model | In | Out | Cached |
|---|---|---|---|
| Haiku 5.5 (Windows app default; prompts up to 100,000 tokens) | 0.10 | 0.50 | 0.01 |
| Haiku 5.5, longer prompts | 0.50 | 2.50 | 0.05 |
| Sonnet 5.5 / 5.6 | 2 | 10 | 0.10 |
| Opus 5.5 / 5.6 (server default) | 4 | 20 | 0.20 |
| Fable 5.2 | 8 | 40 | 0.20 |

A model not on the list is charged at the dearest rate, never as free. The dollar rate starts at £0.80 and is yours to change.

## Examples (estimates, not measurements)

| Work | Tokens assumed | Haiku | Opus |
|---|---|---|---|
| One conversation turn, if you ask Claude | 6,000 in, 400 out | under 0.1p | 2.6p |
| Agent research task | 150,000 in (two thirds cached), 8,000 out | about 1p | 30p, plus searches |
| Any conversation with the local AI | — | free | free |

**AI & costs → Spending** shows what was really used, what each request was allowed to cost, and what SABLE asked you. Your invoice from Anthropic is the final figure.

The daily business idea is written by the free AI. It used to run every 30 minutes on Claude (about £45 a month on Opus).
