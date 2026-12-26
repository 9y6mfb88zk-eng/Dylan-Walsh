# Testing

Results for the current version are in [`TEST_REPORT.md`](TEST_REPORT.md).

## Running the tests

From the main folder, after `npm ci`:

```bash
npm test                                   # server: about 200 tests, one file after another
node --disable-warning=ExperimentalWarning --test test/local-ai.test.js     # one file only
node test/journey.js [folder]              # one person's whole day, in a real browser
npm run test:ui                            # every interface check; writes pictures into docs/screenshots
node test/ui-check.js <folder> app         # every section, cards, dock, alarms, phone pairing, offline
node test/ui-check.js <folder> mission     # Mission Control
node test/ui-check.js <folder> core        # the AI core's states and performance
node test/ui-check.js <folder> voice       # conversation and speech
```

The Windows app, from `desktop/` after `npm ci`:

```bash
npm test                                   # wake word and laptop actions (same as npm run test:desktop in the main folder)
xvfb-run -a node test/electron-e2e.js      # the app from source: voice, alarms, tray (npm run test:electron in the main folder)
npm run dist:linux-dir                     # builds the packaged app the next four need
xvfb-run -a node test/electron-local-e2e.js   # the packaged app with its own server, and with no keys at all
xvfb-run -a node test/packaged-journey.js  # the whole journey inside the packaged app
xvfb-run -a node test/electron-hey-sable.js   # "Hey SABLE" in the packaged app, said by ten computer-made voices
xvfb-run -a node test/electron-security.js   # the limits around SABLE's windows, the clipboard and screenshots
node scripts/schtasks-smoke.js             # Windows only: Task Scheduler accepts the alarm task
node test/windows-installed-e2e.js fresh   # Windows test machines only: installs the real installer and uses it
node test/windows-installed-e2e.js upgrade # the same, over version 6.9 with data in it
```

`xvfb-run` is needed only on a Linux computer without a screen. The browser tests need Playwright. `windows-installed-e2e.js` changes the computer it runs on, so it runs only where `CI` or `SABLE_TEST_INSTALL` is set.

The four interface parts are independent, so run them at the same time. Tests start their own server with a temporary database. They use stand-ins for Claude, the bank and other services (`test/mock-upstream.js`), and for the local AI (`test/mock-ollama.js`). They never spend money or touch your data.

## What GitHub runs on every push

1. **Linux:** server tests, then the wake word and laptop action tests.
2. **Windows:** the same desktop tests, the alarm task, the installer build, and a check of what was built.
3. **Windows, twice:** installs that installer on a clean computer, and over version 6.9, and uses SABLE from start to finish. Prices are real there; Claude and the local AI are stand-ins.
4. **Publishing** happens only from the main branch, and only if all of that passed.

## What covers the free AI and paid requests

`test/local-ai.test.js`: who answers, asking before every paid request, approvals that can't be reused or moved, limits, running out of credit, the local AI stopping, the hardware check, the download and the speed test. The journey does the same by clicking.

## Results for version 7.2, 26 December 2026

These are kept for comparison. They are not the results for 7.3.0.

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
- The local AI on your laptop. Real models were tried on a test machine only: `docs/local-model-results.json`.
- "Hey SABLE" with a real person's voice.
- A real bank connection, real Google Calendar and ElevenLabs.
- The interface on a real iPhone.
- Smoothness on a real graphics card; the test browser draws in software.
