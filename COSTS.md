# Costs

**Spent building this version: £0.** Development and tests used a stand-in for Claude. Nothing was bought and no hosting was started.

## Running costs

| Item | Cost | Needed? |
|---|---|---|
| Laptop hosting | Free | Yes, unless you use the cloud |
| Claude | By use, below | Yes |
| ElevenLabs voice | Free tier, then paid | No; a free voice runs on the laptop |
| Weather, flights, events, maps, currency rates | Free public services | — |
| Tailscale for the iPhone | Free for personal use | For phone access |
| Render cloud server | about $7 a month | Only to run when the laptop is off |
| Apple Developer account | $99 a year | Only for an App Store app, which doesn't exist |

## Claude prices used

US dollars per million tokens, checked December 2026 (`server/sable/usage.js`).

| Model | In | Out | Cached |
|---|---|---|---|
| Haiku 5.5 (Windows app default; prompts up to 100,000 tokens) | 0.10 | 0.50 | 0.01 |
| Sonnet 5.5 / 5.6 | 2 | 10 | 0.10 |
| Opus 5.5 / 5.6 (server default) | 4 | 20 | 0.20 |
| Fable 5.2 | 8 | 40 | 0.20 |

A model not on the list is charged at the dearest rate, never as free. The dollar rate starts at £0.80 and is yours to change.

## Examples (estimates, not measurements)

| Work | Tokens assumed | Haiku | Opus |
|---|---|---|---|
| One conversation turn | 6,000 in, 400 out | under 0.1p | 2.6p |
| Agent research task | 150,000 in (two thirds cached), 8,000 out | about 1p | 30p, plus searches |

Web searches are charged separately by Anthropic. The Usage & Costs page shows what was really used.

## Limits you control

| Limit | Default |
|---|---|
| All AI, per month | £30 |
| Background work, per day | £5 |
| One agent task | £2 |

Requests that could pass a limit are refused before they are sent. The idea generator used to run every 30 minutes (about £45 a month on Opus); it now runs once a day.
