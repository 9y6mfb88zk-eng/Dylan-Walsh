# Known limitations

## Needs attention

1. **The Windows installer can't be built at the moment.** A speech-recognition file it downloads (`sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2`) no longer matches the recorded checksum. The file changed at its source. The new one must be checked before it is trusted, so the check was left in place.
2. **Electron 33 is out of date** and has known security problems (`SECURITY.md`).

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
- Names starting `JARVIS_`, the data folder and the wake word "Hey JARVIS" are unchanged, because renaming them would break existing installs.
- Monzo returns only the last 90 days once a connection is five minutes old.
