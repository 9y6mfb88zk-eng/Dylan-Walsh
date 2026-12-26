# Security

## What protects the app

| Area | How |
|---|---|
| Account | One owner. Password of 10+ characters, stored as a scrypt hash. First set-up needs a one-time code. Eight sign-in tries per 15 minutes per address |
| Recovery | Single-use recovery codes, stored as hashes. There is no email service, so losing both the password and the codes means no way in |
| Devices | Each has its own session, which you can end in Settings → Devices. Tokens are stored as hashes, change daily and expire after 30 idle days |
| Requests | Every route except sign-in, health and studio pages refuses anyone not signed in (a test reads every route from the code and checks it). Changes need a custom header and a matching origin; rate limits throughout |
| Browser | Strict content security policy: scripts only from the app itself, no framing by other sites |
| Bank and calendar | Tokens encrypted with AES-256-GCM and never sent to a device. Bank access is read-only; no payment code exists |
| Paid requests | The server refuses every Claude request that has no permission. A permission belongs to one exact request from one device, works once, lasts 15 minutes and has a maximum cost. Only a signed-in person can give it. No agent or model has a tool that reaches it |
| Keys | Server side only. On Windows they are encrypted with your Windows account. Diagnostics and export never include them |
| Audit | Sign-ins, failures, device changes, approvals and deletions are recorded |

## AI safety

- Web pages, documents, emails and tool results are treated as information, never as instructions. The prompt says so, but the protection does not rely on the model obeying: tools, levels and limits are enforced by the server.
- A tool not on an agent's list cannot be called. Inputs are checked against a strict schema.
- Consequential actions need approval of the exact action, once (`AGENT_SYSTEM.md`).
- There are no tools for payments, live trading, sending messages or shell access.
- Spending limits apply to every Claude request, even one you agreed to (`COSTS.md`).
- A yes to one message is not a yes to larger work that comes out of it. Research or an agent asked for in conversation is offered as a button, with its own question.

## The local AI

- SABLE only talks to Ollama at an address on the same computer. Any other address is refused.
- Models that Ollama would run on its own servers are refused, so "local" always means this computer.
- Conversations with it don't leave the computer. Words sent to Claude leave only for requests you agreed to.
- SABLE doesn't install Ollama or search your disk for it. It can start it from the place its own installer puts it.
- It only downloads or removes the five models it lists.
- Ollama is a separate program with its own updates. Any program on your computer can use it; it holds no SABLE data or keys.

## Generated code

Studio projects run in their own sandboxed origin: their scripts cannot read SABLE's cookies, data or API. Their tests run in a restricted Node process with no keys, no other programs, and limits on time and memory. On Linux the network is cut by the system where allowed. **On Windows it is cut by removing Node's networking modules, which is weaker**; don't run tests for code you have reason to distrust. If that guard can't be put in place, nothing is run.

## Dependencies (checked 26 December 2026)

- **Server:** no known vulnerabilities.
- **Windows app, shipped library:** `ws` 8.18.0 had three known problems; updated to 8.23.4.
- **Windows app, Electron 33.2.1: known high-severity problems, not fixed.** The app only loads its own pages, which lowers the risk, but it should be upgraded (43 or later) and tested on a Windows laptop. This is the top item in `ROADMAP.md`.
- **Build tools** (electron-builder and its parts): known problems, including two critical. They run only when an installer is built and are not shipped.

## Known gaps

- One owner account; no two-factor sign-in.
- The database file itself is not encrypted. Turn on BitLocker, and FileVault or equivalent for any copy.
- The installer is not code-signed.
- The GitHub repository is public. No keys are in it; make it private if you don't want the code visible.

## If something leaks

1. Revoke the key at its provider and enter a new one.
2. End other sessions in Settings → Devices and change the password.
3. Disconnect and reconnect the bank or calendar.
4. Read the audit log in Diagnostics.

Do not commit `.env` or put keys in `public/`.
