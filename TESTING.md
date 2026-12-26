# Testing

```bash
npm test                                   # server: about 170 tests
node test/journey.js                       # one person's whole day, in a real browser
node test/ui-check.js <folder> app         # every section, cards, dock, alarms, phone pairing, offline
node test/ui-check.js <folder> mission     # Mission Control
node test/ui-check.js <folder> core        # the AI core's states and performance
node test/ui-check.js <folder> voice       # conversation and speech
cd desktop && npm ci && npm test           # wake word and laptop actions
```

The four interface parts are independent, so run them at the same time. Tests start their own server with a temporary database and a stand-in for Claude, the bank and other services (`test/mock-upstream.js`). They never spend money or touch your data.

## Results, 26 December 2026

| Suite | Result |
|---|---|
| Server | 166 passed, 0 failed, 2 skipped (need the speech model) |
| Whole journey | 36 passed |
| Interface: app | 79 passed |
| Interface: Mission Control | 65 passed |
| Interface: core | 24 passed |
| Interface: voice | 39 passed. Under heavy load one reduced-motion check failed once, then passed when run again |
| Real daily prices | Bitcoin from Coinbase (364 days) and GBP/USD from the European Central Bank (256 days) |
| Every route without signing in | refused, except sign-in and public pages |
| Text contrast, 33 sections | no text under 4:1 inside a panel |
| Layouts | 1672×941, 1440×900, 1366×768, 1024×768, 820×1180 and phone 390×844: no sideways scrolling |

## Not tested

- Real Claude answers (no key was available), so answer quality is unmeasured.
- A real bank connection, real Google Calendar and ElevenLabs.
- The redesigned interface inside the Windows app, and on a real iPhone.
- Smoothness on a real graphics card; the test browser draws in software.
