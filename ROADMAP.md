# Roadmap

## Now: your first days with the release candidate

1. Install it, set up the free AI, and have a real conversation. Look at the speed test in AI & costs.
2. Say "Hey SABLE" ten times with the check in Settings → Wake word & laptop.
3. Only if you want Claude: add a key and try one opportunity search, one game idea and one script. Compare the cost shown with Anthropic's own figures.
4. Merge this branch when you are happy; that publishes the installer.

## After you've started using it

First:

- Before Electron 46: change how `secrets.js` encrypts keys, because 46 removes the calls it uses.
- Move to electron-builder 26, which clears most of the build-tool warnings.
- Decide on a hosted server, so work continues with the laptop off (about $7 a month).
- Check the interface on a real iPhone, and a real sleeping laptop being woken by an alarm.

Postponed:

- A specially trained "Hey SABLE" detector, if the present one doesn't hear you well enough.
- Free PDF reading on this computer.
- YouTube Analytics, read only.
- "When this happens, do that" rules.
- Working hours and a time limit for background work; how long data is kept.
- Packaging games for Steam and phones; testing Roblox projects in Roblox Studio.
- Card arrangement shared between devices.
- Two-factor sign-in.
- Emailing invoices, with approval each time (needs an email service).
- A signed installer, so Windows doesn't warn (costs money every year).

## Needs a decision from you first

Real payments, live trading, more than one user, and anything with a subscription. Live trading would be a separate project with its own safeguards.
