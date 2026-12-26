// "Hey SABLE" in the real app, through its real microphone path: ten different speakers say it once each, and the app
// counts what it hears (the same check the owner can run in Settings, Voice). Shared by the Linux and the Windows tests.
// The voices are computer-made (Supertonic 3, ten speakers), so this says nothing yet about the owner's own voice.
import { sleep } from "../../test/helpers.js";

/** page: a signed-in window of an app started with fixtures/mic-hey-sable-ten-voices.wav as its microphone (it loops),
 *  with the wake word switched off, so that nothing has been heard yet. */
export async function heySable(page, check, until) {
  const d = (fn, arg) => page.evaluate(fn, arg), LOOP = 33;
  await d(() => jarvisDesktop.wakeCheck(true)); await d(() => jarvisDesktop.setSettings({ wakeEnabled: true }));   // count from the first moment, so nothing starts a conversation
  const ready = await until(() => d(() => jarvisDesktop.getStatus().then((s) => s.kws === "ready" && s.wakeWord === "listening" && s)), 60_000);
  check("wake: the app says it is listening for “Hey SABLE”, and is", ready?.wakeName === "Hey SABLE", JSON.stringify(ready));
  const count = async (seconds) => { await d(() => jarvisDesktop.wakeCheck(true)); await sleep(seconds * 1000); return d(() => jarvisDesktop.wakeCheck(false)); };
  // One count over two loops of the recording. Each count can lose the phrase it starts or ends in the middle of, so two short ones lose twice as many.
  await d(() => jarvisDesktop.setSettings({ wakePhrase: "sable" })); const all = await count(LOOP * 2);
  check("wake: ten speakers say “Hey SABLE”, twice, and at least 9 in 10 are heard", all.heard >= 18 && all.sources.every((s) => s === "HEY_SABLE"), `${all.heard} of 20`);
  await d(() => jarvisDesktop.setSettings({ wakePhrase: "jarvis" })); const none = await count(LOOP);
  check("wake: with “Hey JARVIS” chosen, the same voices saying “Hey SABLE” are ignored", none.heard === 0 && (await d(() => jarvisDesktop.getStatus())).wakeName === "Hey JARVIS", JSON.stringify(none));
  const quiet = await d(() => jarvisDesktop.getStatus()); check("wake: checking never started a conversation", !quiet.lastWake, String(quiet.lastWake));
  await d(() => jarvisDesktop.setSettings({ wakePhrase: "both" }));
  const woke = await until(() => d(() => jarvisDesktop.getStatus().then((s) => s.lastWake && s)), 30_000);
  check("wake: “Hey SABLE” wakes SABLE", woke?.lastWakeSource === "keyword:HEY_SABLE", woke?.lastWakeSource);
}
