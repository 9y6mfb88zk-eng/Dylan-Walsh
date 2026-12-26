# SABLE voice and conversation

How SABLE listens, speaks and keeps a conversation going, which parts run on your laptop, and what each part costs. SABLE was called JARVIS until version 6.9.

**Everything you need for talking is free and runs on your laptop:** the wake word, speech recognition, the local voice and the local AI. Paid voices are optional and off until you allow them.

## Speaking

| Voice | Where it runs | Cost | When it's used |
|---|---|---|---|
| Natural voices: George, Lewis, Emma, Isabella (Kokoro) | On your laptop | Free | "Automatic" uses George, if the laptop has more than about 12 GB of memory. You can choose any of them |
| Local voice (Piper) | On your laptop | Free | While a natural voice is loading, when it is too slow or can't start, on laptops with less memory, or when chosen |
| Browser / Windows voice | Your device | Free | Nothing else is available, or chosen |
| ElevenLabs | ElevenLabs' servers | Billed by ElevenLabs to your key | Your key is set, "Allow paid cloud voices" is on, **and** the voice is "Automatic" or "ElevenLabs" |
| OpenAI | OpenAI's servers | Billed by OpenAI to your key | Your key is set, "Allow paid cloud voices" is on, **and** you picked "OpenAI", or "Automatic" with no ElevenLabs key |

Settings only offers the voices that can actually be used.

**Paid voices need your permission, even if you chose one by name.** They speak only while "Allow paid cloud voices" is on in AI & costs. While it is off, the free voice speaks instead. Their cost isn't counted in SABLE's spending limits, so set a limit with the company too. On a server of your own, `TTS_PROVIDER` in its settings also counts as allowing that voice for "Automatic".

### What makes speech sound less like reading

- **Sentence by sentence:** each sentence is voiced as soon as the AI has written it, so SABLE starts talking within a sentence.
- **Text clean-up:** the same rules apply to every voice (`public/js/speech-text.js`):
  - links, markdown, list markers, citation numbers and emoji are never read out;
  - "£12.50" becomes "12 pounds 50", "21°C" becomes "21 degrees" and "40%" becomes "40 percent";
  - "e.g." becomes "for example";
  - dashes become a short pause, and line breaks become a sentence pause.
- **Dates, times and numbers in the free voices:** "26/12/2026" is said as a date, "7:05" as "7 oh 5" and "9:00" as "9 o'clock". Numbers such as "1,250" and "3.5" are said whole. Before, the local voice stopped at the comma or point, so "1,250" could be heard as "1, 250".
- **Pronunciations:** Settings → Voice & conversation → Pronunciations, one `word = how to say it` per line. They apply to every voice.
- **Speed:** a setting (0.8–1.2×) for every voice, plus "speak more slowly" / "speak faster" / "normal speed" for the rest of a conversation.
  - ElevenLabs: its speed parameter.
  - OpenAI: delivery instructions for gpt-4o-mini-tts (the speed parameter for older models).
  - Natural voices and Piper: the length of each sound.
  - Browser voice: the utterance rate.
  - Piper changes speed less than the others: 0.8× makes a sentence about 11% longer, and 1.2× only slightly shorter, because Piper stretches the words but not the pauses.
- **Volume:** a setting that applies immediately, even mid-sentence.

### The free voices

Both run on your laptop with sherpa-onnx, the engine SABLE already uses for speech recognition.

- **Natural voices:** Kokoro 82M, version 0.19, full-size model. Four British speakers are offered.
- **Local voice:** Piper "northern_english_male" (medium quality).
- **Phonemes:** text is converted by espeak-ng through the `phonemizer` package, clause by clause, keeping punctuation so the voice pauses at commas and full stops. A few sounds are then rewritten for Kokoro.

**How SABLE chooses between them.** A natural voice is much more work for the computer, so SABLE times it.

- At start-up the local voice speaks until the natural voice has loaded and been timed.
- If making speech takes more than 0.8 of the time it takes to say it, the local voice takes over.
- If one sentence is overdue, the local voice says that sentence, so you aren't left in silence.
- SABLE tries the natural voice again after 10 minutes. Each time it is too slow, the wait is six times longer.
- If the natural voice's files are missing or damaged, the local voice speaks.
- A preview in Settings always uses the voice you pressed, and says if it is too slow for conversation.

**Speed.** Time to the first sound of a sentence, measured on the test machine (4 processor cores, 2 used for the voice). Each figure is the middle of five runs. In brackets: that time as a share of the sentence's length. Under 1 keeps up with speaking.

| Voice | Short (1.3 s) | Medium (2.4 s) | Long (8 s) |
|---|---|---|---|
| Piper | 0.07 s (0.06) | 0.13 s (0.06) | 0.49 s (0.07) |
| **Kokoro, full size (used)** | 0.66 s (0.51) | 1.11 s (0.46) | 3.33 s (0.42) |
| Kokoro, int8 (not used) | 1.55 s (1.20) | 2.53 s (1.03) | 7.91 s (0.98) |

- These were taken while other programs were using little of the processor. An earlier quiet run gave Kokoro 0.79, 0.47 and 0.47, and int8 1.49, 1.08 and 0.88.
- **On a busy machine** (other programs using most of the processor), Kokoro took 0.60 to 1.90 and int8 1.03 to 1.96. The local voice then takes over.
- **With 4 threads** on the quiet machine Kokoro took 0.26 to 0.31. SABLE gives it half the processor, up to 4 threads.
- **Your laptop hasn't been measured.** A local AI writing its answer at the same time also slows the voice. That was not measured.
- Speech is made a sentence at a time, so a long first sentence starts later.

**Memory and size.**

| Voice | Memory in use | Size on disk |
|---|---|---|
| Piper | about 160 to 330 MB | 63 MB |
| Kokoro, full size | about 490 to 800 MB | 351 MB |
| Kokoro, int8 (not used) | about 630 MB | 140 MB |

The download for Kokoro is 320 MB, so expect the installer to grow by about that much. The finished installer hasn't been measured.

**How clearly they speak.** 15 sentences with prices, dates, times and the name SABLE were spoken, then heard by SABLE's own recogniser (168 words, full-size Kokoro).

| Voice | Words heard wrongly |
|---|---|
| Piper, before the number fix | 14 (8.3%) |
| Piper, now | 5 (3.0%) |
| Emma, Isabella, Lewis | 1 each (0.6%): "Larnaca" |
| George | 0 |

- One run of 15 sentences is a small test. Piper varies a little each time.
- This shows that the words are clear. It doesn't show that a voice sounds natural: **no person has judged that yet.** Listen with the Preview buttons.

**Where the files come from.** Both voices are downloaded from sherpa-onnx's releases when the installer is built, and the build stops if a fingerprint (SHA-256) doesn't match.

- **Why not the int8 model:** it is smaller, but needed about twice as long, too slow for conversation.
- **Why not Kokoro 1.0:** its packages were replaced on 26 December 2026 and don't match the publisher's own list of fingerprints. They weren't unpacked or tested.

**Licences and attribution:**

- Kokoro 82M by hexgrad: model and voices **Apache-2.0**. The licence is shipped beside the model.
- Piper's voice dataset: OpenSLR 83 (Crowdsourced high-quality UK and Ireland English Dialect speech data set, Demirsahin et al., Google), **CC-BY-SA 4.0**. The voice model was trained from it by the Piper project (rhasspy).
- sherpa-onnx: Apache-2.0.
- `phonemizer` (npm): Apache-2.0, bundling espeak-ng data (GPL-3.0).
- **Rejected voice:** the "alan" British voice is not used, because its source dataset is marked "All Rights Reserved".

## Listening

- **Wake word:** "Hey SABLE" and "Hey JARVIS" both work on the laptop. So does "JARVIS" alone. See "The wake word" below.
- **Without a wake word:** press Ctrl+Shift+Space, or click the core. On the iPhone, tap the core or the microphone.
- **Endpointing:** voice activity detection with an adaptive noise floor and hysteresis. SABLE stops listening after a pause you can set (Settings → Microphone & speech; default 1.2 s, 1.8 s if you've said very little). Sensitivity is adjustable and can be calibrated.
- **Recognition:** NVIDIA Parakeet TDT 0.6B v2 on the laptop (free and private). OpenAI's paid transcription is a fallback, used only if you added a key and allowed paid voices.
  - Before recognition the audio is cleaned: rumble removed, background gated (new in 6.8), silence trimmed, quiet speech normalised and the end padded.
  - A confidence estimate decides whether SABLE asks you to repeat.
- **Background gate (6.8):** audio more than 12 dB below your own speaking level, such as a TV or other people further away, is turned down before recognition. Margins keep the start and end of your words intact. Measured: `docs/performance.md` → "JARVIS 6.8".
- **faster-whisper:** considered, not added.
  - On Windows it needs a separate Python runtime with CTranslate2.
  - On the earlier benchmark, Parakeet already made far fewer errors than Whisper base.
  - Larger Whisper models are slower on a laptop CPU.
  - Parakeet runs on the engine SABLE already ships.
- **Microphone page:**
  - device choice (it refreshes when a microphone is plugged in or removed);
  - a live level meter with clipping warning and a live test;
  - noise suppression, echo cancellation and automatic gain;
  - calibration with a test sentence;
  - a live status line: microphone, state (standby / listening / in a conversation), recogniser and model, the last thing heard with its confidence and time, and any recognition error.

## The wake word

| Phrase | Detector | Notes |
|---|---|---|
| "Hey SABLE" | sherpa-onnx keyword spotter | New in 7.3.0 |
| "Hey JARVIS" | openWakeWord, trained for this phrase, and the keyword spotter | Also works if the keyword spotter can't start |
| "JARVIS" | Keyword spotter | Can be turned off |

- **Where:** Settings → Wake word & laptop. Choose "Hey SABLE or Hey JARVIS" (the usual setting), or only one of them.
- **Private:** both detectors run on the laptop. No audio leaves it while SABLE waits for the phrase.
- **iPhone:** no wake word. Apple doesn't let apps listen in the background.

**How well "Hey SABLE" works.** It was measured with computer-made voices only, not yet with yours. A real voice, room and microphone can give a different result.

Measured 26 December 2026 with ten natural-sounding computer voices (Supertonic 3), each phrase under the same conditions. **Your own voice hasn't been tested.** Use Settings → Wake word & laptop → "Check it with your voice".

| Condition | "Hey SABLE" heard | "Hey JARVIS" heard (keyword spotter) |
|---|---|---|
| Quiet room | 80 of 80 | 40 of 40 |
| Far away, echoing room | 75 of 80 | 34 of 40 |
| Very soft voice | 78 of 80 | 40 of 40 |
| Fan or traffic noise | 71 to 74 of 80 | 35 to 38 of 40 |
| Loud noise | 41 to 45 of 80 | 25 to 30 of 40 |
| People talking behind you | 57 to 69 of 80 | 31 to 34 of 40 |
| Loud talking behind you | 27 to 28 of 80 | 13 to 17 of 40 |
| Straight after other speech, 0.3 s pause | 62 of 80 | 38 of 40 |
| After other speech, 1 s pause | 79 of 80 | 40 of 40 |

- **Speaking very fast** (25% above normal): "Hey SABLE" was heard 28 of 40 times. The recordings above are at normal and slow speeds.
- **False alarms:** 24 minutes of ordinary speech woke it once, on "Hey, sable brushes are the best". Of 250 sound-alikes ("Hey Mabel", "the table is ready"), only "Hey, stable prices again" woke it, 2 times in 10.
- **Robotic voices** (espeak, festival and similar) do much worse: 53 of 270 for "Hey SABLE". "Hey JARVIS" does better there: 65 of 135. The earlier "4 of 12" result came from such voices, and from a spelling and sensitivity that didn't suit the phrase.
- **A fault found on the way:** after hearing one phrase, the detector was partly deaf to the next (6 of 10 heard). It now starts afresh each time (10 of 10).
- **In the packaged app**, through its real microphone path: 10 of 10, twice (`desktop/test/electron-hey-sable.js`).

**Check it with your voice.** Settings → Wake word & laptop → "Check it with your voice" → Start. Say "Hey SABLE" ten times, a few seconds apart. SABLE counts how many it hears, and doesn't answer while it is checking. Nine or ten is reliable. If it is fewer than six, use "Hey JARVIS" or the keyboard shortcut.

## Conversation

- **Session:** after the wake word you stay in a conversation. Follow-ups need no wake word until you're quiet for the timeout, or say "End conversation" / "Stop listening" / "Go back to standby".
- **Commands handled on the device (no AI round trip):**
  - "Stay with me", "Listen again", "Repeat that";
  - "Speak more slowly", "Speak faster", "Normal speed";
  - "Be brief" / "Keep it short", and "You can go into more detail";
  - "Wait" / "Hang on" / "Stop", which stop SABLE and listen;
  - "Mute".
- **Interrupting:** say "Hey SABLE", "JARVIS", "Wait…" or "Hold on…" while it's talking (laptop), tap the core or mic, or type.
  - Playback stops at once.
  - The AI request is cancelled on the server, so no further text is generated, or paid for if Claude was answering.
  - Only the part already produced is saved.
  - SABLE is told how much you actually heard, so "Wait, explain that again" refers to the right thing.
  - "Wait" and "Hold on" only work while SABLE is speaking in a conversation. They're ignored when SABLE's own sentence contains a similar word (its own voice coming back through the speakers).
- **What the local AI is given each turn:** the date, your open tasks, coming reminders and events, up to 14 recent messages (older ones as a short summary), up to three saved memories that fit, and whether you interrupted. It is kept short, because a small model on a laptop has to read it all each time. Nothing leaves the computer.
- **If a paid answer is needed,** SABLE says so and shows the price. You agree on the screen, never by voice. The only exception is an amount you set yourself, below which SABLE needn't ask.
- **What Claude is given, if you agree to use it:**
  - the last 20 messages (older ones as a running summary);
  - what SABLE looked up for its recent replies (e.g. `get_weather(place=Larnaca)`), so "What about the weekend?" stays on the same subject;
  - any interruption;
  - "be brief" if you asked for it;
  - pending confirmations;
  - saved memories relevant to the message (not looked up for short remarks like "Brilliant").
- **Memory:** nothing from a conversation is saved as a memory unless you ask, or agree when SABLE asks.
  - Summaries of long conversations stay with that conversation. From 6.8 they're only copied into long-term memory if you turn that on (Settings → Preferences).
  - Existing memories can be inspected, edited and deleted in Memory & Notes.

## Personality

- **Prompt:** describes SABLE's manner and speaking style (`server/brain.js`, `PERSONA_BASE`; for the local AI a shorter one, `localSystem` in `server/ai/assistant.js`), with tone illustrations it's told not to reuse. The truthfulness rules come first and are unchanged.
- **Form of address:** how often SABLE says "Sir" (never / rarely / occasionally / often) is a setting. Each turn SABLE is told when it has used it recently, so it stays occasional.
- **Openings:** SABLE is shown how its recent replies began, so it doesn't open them all the same way.
- **Short spoken lines:** SABLE's own lines ("Standing by", "I'm here", "I'll slow down"…) come from a varied set (`public/js/phrases.js`) and never repeat twice running.
- **Not tested:** the prompts shape how the AI writes; they don't make a model more capable. They could only be tested here with stand-ins. How natural the replies sound with a real local model, or with real Claude, hasn't been tested.
