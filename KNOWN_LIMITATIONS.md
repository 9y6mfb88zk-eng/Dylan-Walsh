# Known limitations

## Needs attention

1. **Claude itself has not been tried.** No key was available, so Claude was tested with a stand-in that returns fixed answers. The free local AI was tried for real, but on a test machine, not on your laptop: `docs/local-model-results.json`. The speed test in AI & costs measures your own computer. Small models sometimes misunderstand; SABLE stops them making up your figures or changing things you didn't ask to change.
2. **Nothing runs while the laptop is off.** That needs a hosted server (about $7 a month) and your decision. Even then, the local AI would run only on the machine SABLE is installed on, and most small servers can't run a useful model.
3. **Electron 45 is new in this version.** It passes every app test on Linux and on a clean Windows computer. It has not been used on a real laptop yet.
4. **The installer isn't code-signed**, so Windows warns before it runs.
5. The speech model's publishers changed their file. The build uses the original from the 6.9 installer, checked by its fingerprint. That copy must stay available.

## The free local AI

- You install Ollama yourself, once. SABLE doesn't install it.
- It needs memory and disk space. If your computer hasn't enough, SABLE says so. Tasks, reminders, alarms and records still work.
- It is a small model. It knows less than Claude, can be wrong about facts, and has no web search. Its ideas are not checked against today's market.
- It can't read PDFs, do web research or run the specialist agents. Those need Claude, and SABLE asks first.
- Long text documents are read in part. SABLE says how much it read.
- Without any AI, briefings are read out as plain facts. News headlines need Claude.

## By design

- One owner; not a service for other customers.
- No payments, live trading or automatic sending of messages.
- SABLE asks before every paid request, unless you set an amount below which it needn't, or a daily amount for conversation with Claude.
- A Claude Pro or Max subscription can't be used. It doesn't include API use, and Anthropic asks apps to use an API key.
- SABLE's spending limits cover Claude only. Cloud voices are billed by their own companies and aren't counted.
- On the laptop, nothing runs while it is off or asleep. Work continues when it wakes.
- Trading prices are daily closes and backtests are simplified. Results say nothing certain about the future.
- Business scores are the AI's or your judgement, added up by fixed weights. They are not predictions.
- Invoices are not tax advice. An issued invoice can't be deleted.

## Smaller things

- Creative ideas are ordinary projects of the kind "creative"; there is no separate list.
- Home card positions are kept per device and don't follow you to another one. On phones the cards are a fixed list.
- Dragging cards needs a mouse or pen.
- In the dock, Browser opens Chrome through the Windows app; in an ordinary browser it opens web research instead. The terminal button opens a command line for SABLE itself, not a system shell.
- "Hey SABLE" and "Hey JARVIS" both work on the laptop. "Hey SABLE" was measured with computer-made voices only, not yet with yours. Settings → Wake word & laptop has a check for that. If it doesn't hear you well, use "Hey JARVIS" or Ctrl+Shift+Space.
- GBP/USD and other currencies have one rate per working day and no live price.
- PC and mobile games run in a browser; they are not packaged for a store. Roblox projects have never been opened in Roblox Studio.
- No YouTube statistics, no general "when this happens, do that" rules, no choice of how long data is kept.
- Monzo returns only the last 90 days once a connection is five minutes old.
