# Known limitations

## Needs attention

1. **Real Claude has not been tried in this version.** All AI features were tested with a stand-in that returns fixed answers. They work from start to finish; how good the real answers are is unknown.
2. **Nothing runs while the laptop is off.** That needs a hosted server (about $7 a month) and your decision.
3. **Electron 33 is out of date** and has known security problems (`SECURITY.md`).
4. **The installer isn't code-signed**, so Windows warns before it runs.
5. The speech model's publishers changed their file. The build uses the original from the 6.9 installer, checked by its fingerprint. That copy must stay available.

## By design

- One owner; not a service for other customers.
- No payments, live trading or automatic sending of messages.
- On the laptop, nothing runs while it is off or asleep. Work continues when it wakes.
- Trading prices are daily closes and backtests are simplified. Results say nothing certain about the future.
- Business scores are the AI's or your judgement, added up by fixed weights. They are not predictions.
- Invoices are not tax advice. An issued invoice can't be deleted.

## Smaller things

- Creative ideas are ordinary projects of the kind "creative"; there is no separate list.
- Home card positions are kept per device and don't follow you to another one. On phones the cards are a fixed list.
- Dragging cards needs a mouse or pen.
- In the dock, Browser opens Chrome through the Windows app; in an ordinary browser it opens web research instead. The terminal button opens a command line for SABLE itself, not a system shell.
- The wake word is still "Hey JARVIS". "Hey SABLE" was tried with the detector on the laptop: it was heard 4 times out of 12 at best. It needs a specially trained model.
- GBP/USD and other currencies have one rate per working day and no live price.
- PC and mobile games run in a browser; they are not packaged for a store. Roblox projects have never been opened in Roblox Studio.
- No YouTube statistics, no general "when this happens, do that" rules, no time limit per task, no working hours, no choice of how long data is kept.
- Monzo returns only the last 90 days once a connection is five minutes old.
