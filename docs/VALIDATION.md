# Validation status

Checked on 11 November 2026 in Windows with Node.js 24 and desktop Chrome.

## Automated checks

- 31 unit tests pass. Coverage includes seller calculations, custom-plan validation, draft/agreed Word exports, source handling, progress comparison, bounded recovery, microphone buffering and exact 16 kHz worklet output from 44.1/48 kHz input.
- Isolated HTTP checks pass for plan drafting, approval rejection, save/retrieve, progress persistence, action completion and draft/saved DOCX downloads. Draft export does not save or approve a plan.
- A real Chrome voice test using local synthetic speech completed the concern-to-draft, explicit spoken approval, saved-plan and Word-download steps with Gemini. It used the actual AudioWorklet and live audio transport, with an isolated temporary database.
- Repeat runs still showed intermittent preview-model failures, including an interrupted save response. A successful run is functional evidence, not proof of reliable production operation. Earlier longer tests also exposed an overly early listening indicator. Tool-before-speech ordering, true turn-completion handling, a small reasoning budget and bounded fresh-session recovery address those observed paths; they do not guarantee an upstream preview service will never fail.

## Final human check still required

Synthetic speech tests are not a substitute for the candidate's physical microphone and browser. The final 1–2 minute human screen recording is not included. Follow `SUBMISSION_CHECKLIST.md`, enable microphone and system audio in the recorder, play the video back, and attach it separately.

The experimental in-app screen recorder was removed because it returned empty captures in automated testing. Use Windows Snipping Tool or OBS for the submitted recording.

## Practical limitations

- Latency depends on network, model load, source retrieval and task complexity. On-screen reply timing is approximate.
- The Live model is a preview. A matching transient error gets one reconnect attempt and a request to repeat the last question. Quota/permission failures are not repeatedly retried.
- Up to five seconds of audio can be retained during tools or backpressure. Voiced overflow is reported; the app does not claim unlimited buffering.
- No real Snapdeal systems, payments, supplier contacts or automatic follow-up calls are involved. All account data is mock.
- The source archive has no API key, account history, browser profile or recording. A recipient needs their own Gemini key or a live demonstration by the author.

## Reproduce

Run `npm test` and `npm run test:smoke`. The optional `npm run test:browser` uses live API quota, Windows speech fixtures and Chrome; it stores test data in a temporary isolated location and deletes that data afterwards. It does not use the human microphone.
