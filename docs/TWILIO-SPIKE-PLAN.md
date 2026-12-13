# Twilio call spike plan (not started)

Status: plan only, checked on 2026-12-10. Nothing is bought, deployed or connected. Nothing touches the main ReapEat app.

Sources read: Twilio docs (Conversation Relay overview and onboarding, WebSocket messages, trial account and trial Voice pages, post-upgrade free units) and Devpost search snippets. The official rules page (https://twilio.devpost.com/rules) returned HTTP 403 to my fetch tool, and so did the main Devpost page. The dates and the list of technologies below come from search-result snippets of those pages. **Someone must read the rules in a browser and confirm them before spending anything.**

## Contest facts (from snippets, to confirm in the rules)
- Hackathon period: 2026-12-01 09:00 PT to 2027-01-25 17:00 PT.
- Judging period: 2027-02-04 09:00 PT to 2027-02-16 17:00 PT. Winners announced 2027-02-19.
- Accepted technologies: Conversation Relay or Agent Connect (listed as recommended), Media Streams, Elastic SIP Trunking. Plain `<Gather>/<Say>` is not on the list, so it is dropped from this plan.
- Not yet confirmed: exactly how judges test (live call, video, or both), the submission requirements about testing access, and whether promo credit is offered.

## Chosen first option: Conversation Relay
Reason: Twilio handles speech-to-text, text-to-speech and interruption. Our server only exchanges text over a WebSocket, which fits `DialogueEngine` (text in, text out). Agent Connect stays the fallback; check its docs and compatibility before switching, since it is an SDK layer with more setup.

Flow:
1. Caller dials the Twilio number. The number's Voice URL (or a TwiML App) returns `<Connect><ConversationRelay url="wss://…" welcomeGreeting="…" />`.
2. Twilio opens a WSS connection. Messages: `setup` (has the call id, use it as the session id), `prompt` (caller's transcribed `voicePrompt`), `interrupt`, `dtmf`, `error`.
3. We reply with `{type:"text", token, last:true}`. Mark replies `interruptible: true` so the caller can say "next" while a step is being read.
4. `setup` calls `engine.start(callSid)`. `prompt` calls `engine.handle(callSid, text)`. A turn with `stopSpeech` sends no new long text, only a short acknowledgement. A turn with `state.ended` sends the reply and then `{type:"end"}`. WebSocket close calls `engine.end(callSid)`.
5. Text normalization: Twilio advises writing numbers and abbreviations in spoken form. Measures such as "1 clove" are fine; check how the voice reads "1 teaspoon, optional".

### Role of an LLM
Not required. If one is added for natural phrasing, it may only map a transcript to one of: next, back, repeat, silence, stop, or an ingredient name. The reply text and quantities always come from the engine and the recipe. If the model returns anything else, use the engine's fallback. Start without a model and see whether keyword matching is enough on real transcripts.

## Requirements
- Public `wss://` endpoint, plus an HTTPS endpoint for the TwiML. For development use a tunnel (the URL changes per run). For judging a stable host is needed.
- Validate `X-Twilio-Signature` on the WebSocket handshake (Twilio documents this) with the auth token and the exact URL.
- Account setting: accept the "predictive and generative AI/ML features addendum" in Console, Voice > Settings > Privacy & Security. This is an account-level consent. The owner must do it knowingly.
- Credentials (Account SID, Auth Token) only in server environment variables. `.env` is git-ignored. Add `.env.example` with names only.
- Adapter code in `src/twilio/`. The engine stays free of Twilio imports.
- Demo recipe only. No pantry data. No call recording. Do not keep caller numbers in logs.

## Findings: external callers and trial limits (from Twilio docs)
- `<ConversationRelay>` is **blocked on trial accounts** (the trial Voice page lists it with `<Stream>`, `<Record>`, `<Dial><Number>` and others, and replaces it with a spoken message). Conversation Relay therefore needs an upgraded (paid) account.
- On trial, calls to and from Twilio numbers work only with verified numbers (up to 5 per account), and only within the sign-up country. A trial also expires after 30 days. A judge's phone would not be verified, so a trial cannot serve external callers.
- Upgrading removes the verified-recipient restriction. Billing then follows normal rates after free units. The docs list post-upgrade free units that include 75 voice minutes and 30 Conversation Relay units (unit meaning to confirm), and a free first month for one US local or toll-free number. Sign-up upgrade gives a 30% bonus on free units.
- Third-party pages quote Conversation Relay at about $0.07 per active minute on top of voice minutes (about $0.0085 per inbound minute and $1.15 per month for a US local number). These are secondary sources; confirm on Twilio's pricing page.
- US-based callers dialing a US number are the simplest case. If the owner's sign-up country is not the US, check number availability and regulatory bundles for the chosen country. Judges may call from anywhere, so international inbound cost and reachability need a check too.

## Cost sketch (to confirm, no money spent)
Assume 3-minute calls. About $0.07 + $0.0085 = under $0.08 per minute, so roughly $0.25 per call. 100 test and judge calls would be about $25, plus under $2 for a number over a month and hosting. Free units may cover part. Set a spending cap (Twilio usage triggers or a small preloaded balance, no auto-recharge) before the first call.

## Availability until judging ends (2027-02-16 17:00 PT)
- The number must stay active until at least 2027-02-16, and until 2027-02-19 to be safe. Calendar a check on 2027-02-03 (the day before judging).
- A paid account and the number persist if the balance is not exhausted. Use a balance that covers the whole window with margin, and no auto-recharge.
- Host: a free-tier host that sleeps would drop calls. Pick a host that stays up, and check cold start time, or accept a small paid instance with the owner's approval.
- Provide judges with the number, the sample script and the "hours of availability", in the submission. A fallback is the video of a live call plus the local text demo.
- Decide who monitors the number, the logs and the balance during 2027-02-04 to 2027-02-16.

## Free work first (in this repo)

Status 2026-12-10: items 1 to 3 are done in a simplified form (see `docs/DIALOGUE.md`, section Conversation Relay adapter): `src/twilio/relay.ts`, `server.ts`, `scenario.ts`, `npm run demo:relay`. Fixtures are built in code from the documented message shapes, not recorded from a real call. Item 4 (signature validation) is not done.

1. Recorded and synthetic Conversation Relay messages, as JSON fixtures: `setup`, `prompt`, a partial and a repeated prompt, empty or silent prompt, `interrupt`, `dtmf`, an unknown message type, and WebSocket close.
2. A pure message handler `handleRelayMessage(sessionStore, message) -> messages[]`, with tests. No network, no Twilio package.
3. A small `ws` server around it, run locally with a script that replays the fixtures.
4. Signature validation function with a test using a known sample from the Twilio docs.

Open point for fixtures: the exact JSON field names must be copied from the WebSocket messages doc, not recalled.

## Steps that need the owner (not started)
1. Read the rules in a browser. Record: required technology, how judges test, testing-access wording, dates, promo credit.
2. Create or use a Twilio account, accept the AI/ML addendum, and decide upgrade and spending cap. This is a purchase and needs explicit approval.
3. Buy one number in the chosen country. Choose the host and deploy over HTTPS/WSS.
4. Live call from the owner's phone with the sample script: next, back, repeat, "how much garlic", "how much salt", boundaries, stop, goodbye. Check recognition, pauses and interruption. Record the result and cost.
5. Live call from a phone that is not the owner's and not verified on the account. This is the external-caller check.
6. Prepare judge access text and a go or no-go decision.

## Risks
- Rules wording on testing access is unknown to me until the rules are read.
- Conversation Relay needs a paid account. If the owner will not upgrade, a live external call is not possible.
- The speech recognizer may mishear "back" or "next". Mitigation: hints in the Relay configuration (see the `hints` message) and the engine's explicit fallbacks.
- Interruption while a step is read: caller says "next", the old speech stops and the new step starts. Needs a live test.
- Number, host or balance lapses during judging.
