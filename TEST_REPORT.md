# Test report: SABLE 7.3.0 RC1

26 December 2026. This lists what was run, on what, and what was not. How to run each test is in [`TESTING.md`](TESTING.md). What each feature's status rests on is in [`FEATURE_REGISTER.md`](FEATURE_REGISTER.md).

## Results

| Test | Where | Result |
|---|---|---|
| Server tests, with the voice files in place (`npm test`) | Linux | 289 of 289 |
| Desktop unit tests | Linux | 13 of 13 |
| Whole journey in a browser: sign up, agents, approvals, money, trading, studio, restart, delete the account (`test/journey.js`) | Linux | 75 of 75 |
| The same journey in a narrow window (1008 × 681) | Linux | 75 of 75 |
| Interface checks (`test/ui-check.js`) | Linux | 219 of 219 |
| Packaged app: the same journey (`packaged-journey.js`) | Linux | 74 of 74 |
| Packaged app: alarms, tray, voice, permissions (`electron-e2e.js`) | Linux | 28 of 28 |
| Packaged app: a recorded question, understood and answered without the cloud (`electron-local-e2e.js`) | Linux | 21 of 21 |
| Packaged app: "Hey SABLE", and nothing left running after a crash (`electron-hey-sable.js`) | Linux | 7 of 7 |
| Packaged app: limits around its windows (`electron-security.js`) | Linux | 13 of 13 |
| **Installer on a clean Windows computer: install, use everything, restart, uninstall** | Windows | Still running |
| **Installer over version 6.9, keeping its data** | Windows | Still running |

The Windows build and its logs: GitHub, Actions, run 52010978700.

## What was real and what was a stand-in

| Part | Tested with |
|---|---|
| Claude | A stand-in with fixed answers. **Real Claude has not been tried**: no key was available |
| Local AI | A stand-in in the tests above, and three real models separately (below) |
| Bitcoin and GBP/USD history | Real prices from Coinbase and the European Central Bank, in the Windows test |
| Speech | Recorded and computer-made voices. Nobody has spoken to it |
| Bank, Google Calendar, weather | Stand-ins |
| Roblox Studio, a real iPhone, a real laptop going to sleep | Not tested |

## SABLE with real local models

Run with `test/local-model.js`; every question and answer is in [`docs/local-model-results.json`](docs/local-model-results.json).

| Model | Checks | Memory | Usual answer | Slowest |
|---|---|---|---|---|
| qwen3:4b-instruct | 15 of 15 | 4.0 GB | 16 s | 29 s |
| qwen3:1.7b | 15 of 15 | 2.3 GB | 6 s | 12 s |
| llama3.2:3b | 15 of 15 | 3.3 GB | 14 s | 27 s |

Reminders, tasks and lists were done at once, because they need no model. The checks ask whether an answer is usable and true to SABLE's own data, not whether it is good. The two smaller models are clumsy at times: asked for a bank balance, qwen3:1.7b only said it would look; asked for a video idea, llama3.2:3b gave the weather.

These are one shared test computer's figures, with 4 processor threads and no graphics card. The speed test in AI & costs measures yours.

## Faults found by these tests and fixed in this version

- A question typed as soon as the Conversation page opened could vanish from the screen, with its answer. It froze the Windows check.
- A click on a menu entry was lost if the menu was still sliding open. It failed one Windows run.
- With real models: a small one made up a bank balance, and another put an event nobody asked for in the calendar. SABLE's own code now stops both, whichever model is used.
- After a crash of the Windows app, its server could keep running.
- Small local models said "I've added that" without doing it. Plain requests no longer depend on a model.
- Yearly bills were never counted in the money pages, and bills were counted before their first date.
- A signed-out device kept receiving updates until it disconnected.
- The error for a request that couldn't be read repeated part of it back to its sender, which could include a password.
- Repeating tasks for three of the agents could be approved and were then refused.
