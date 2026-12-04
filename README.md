# Snapdeal Mini AI Virtual KAM

A browser voice agent that responds to the actual seller question, investigates the problem, searches the live web for evidence and case studies, and saves a tailored recovery plan after agreement. Independent prototype with mock account data.

## Run

Requires Node.js 22+, a Gemini API key with Live and Google Search grounding access, and Chrome or Edge with microphone access.

```powershell
# Copy .env.example to .env and set GEMINI_API_KEY locally. Never commit .env.
npm start
```

Open http://localhost:3000 and click Start voice call. No package installation is required. The permanent API key stays on the server; the browser receives a single-use ephemeral token. Asha uses Gemini Live native audio for both speech understanding and spoken answers. Browser text-to-speech is used for the Test speaker diagnostic and for a single short confirmation after a recovery draft is created. The draft itself is available on screen.

## Open-ended conversation

Asha can chat about everyday topics as well as seller questions. **Reply language** defaults to English, even if you speak Hindi. Select **Hindi / Hinglish** for Hindi replies or **Match my language** to switch with the conversation. Ask explicitly for a translation when you want one. Spoken input uses an English transcription hint for every reply mode. If Gemini captions speech in another writing system, the app flags that part and asks you to repeat it or type it.

There is no scripted interview, keyword router or predefined action template. The model decides which question to ask, whether more information is needed, when to search, and which actions fit the seller constraints. Instructions enforce evidence, concise speech and approval rules, rather than a conversation sequence.

Try different problems:

- “My best sellers are out of stock, and my supplier cannot deliver for two weeks. I have little cash. What should I do?”
- “Forget stockouts. My traffic is steady but people are not buying. Find a relevant published case study and explain a low-budget experiment.”
- “Should I reduce prices if my margin is only 10 percent?”
- “Returns increased because buyers say the product looks different. What evidence should we collect first?”
- “That suggestion is too expensive. Give me a cheaper alternative.”

Seller assertions are treated separately from the dashboard's mock aggregates. Asha should acknowledge a changed scenario instead of forcing a stockout explanation. Live generation is probabilistic: evaluate relevance and evidence, not exact wording.

## Web research and case studies

Google Search grounding is enabled directly in the Live session alongside business function tools. Search-assisted responses are returned by Gemini. Its Live API sometimes returns only Google search suggestions, with no direct article citations; this is labelled explicitly. A separate public-article reading tool fetches actual HTTPS pages for source-based analysis. Article links, search suggestions and a timestamp appear in the Web research & case studies panel. The app accepts only HTTP(S) source links and renders research text as text, not executable markup. Google's search suggestion HTML runs in a sandboxed iframe.

An answer without direct article metadata is not labelled source-verified research. Google search suggestions remain available when article citations are absent. The article reader uses public HTTPS only, checks resolved IPs, pins DNS resolution, validates redirects and limits download size and time. It cannot read paywalls, arbitrary PDFs or JavaScript-only pages. Published vendor success stories are self-reported evidence; guides are not labelled case studies. Research is a search-grounded synthesis, not a systematic review or a guarantee that this seller will achieve another business's results. Search may add latency and is subject to provider quota/billing. The agent is instructed to use anonymous business context in search queries; do not share personal or confidential data during this demo.

## Tools and persistence

- `get_seller_metrics`: fetch aggregate mock data and deterministic calculations.
- `read_public_business_source`: fetch a discovered or seller-provided public article and return its text, URL and limitations.
- `prepare_recovery_plan`: validate model-authored actions, owners, timing, measures and follow-up. Attach research from the current call.
- `create_plan_document`: create a real downloadable Word document from a draft or saved plan; no approval side effect.
- `save_recovery_plan`: persist the draft only after agreement.
- `get_plan_progress`: retrieve the saved baseline, completed actions and progress reviews for follow-up voice conversations.
- `get_recovery_plan`: retrieve earlier saved plans.

Node.js serves the app and uses serialized atomic JSON writes in ignored `data/plans.json`. Drafting does not save. History and JSON export retain the plan and attached research. Research is cached temporarily until attached to a plan. The server does not store raw call audio.

## Data and scope

Only assignment mock metrics are used: sales and orders down 32.5%, ASP unchanged at 500 rupees, cancellations up 6 percentage points, and stockouts increasing from 5 to 18. Comparable completed 30-day periods are an explicit assumption. The cancellation denominator is unknown; do not double count cancellation losses. These observations are not causal proof. No traffic, SKU performance, margins or Snapdeal policies are invented.

Plans do not modify real Snapdeal systems, spend money, contact suppliers or trigger automatic calls. Follow-up dates are saved checkpoints. This localhost single-seller prototype has no authentication and should not be publicly exposed as-is. Production needs authentication, seller isolation, rate limits, stronger consent enforcement, audited authorization and durable hosted storage. Voice-tool consent is prompt-mediated plus an explicit boolean; it is not sufficient for real financial operations.

## Checks

```powershell
npm test
npm run test:smoke
node tests/live-smoke.mjs
```

Unit tests cover calculations, custom plan validation, speech playback handling and source extraction. HTTP smoke verifies endpoints and persistence using an isolated temporary data file. The optional live smoke uses API quota, searches for an unrelated conversion case, reads a real primary-source article, distinguishes search-only evidence, and asks for an original conversion plan without saving it. Run it after starting the server.

See docs/TECHNOLOGY_NOTE.md and docs/DEMO_SCRIPT.md for submission materials. The final recording still requires an actual microphone conversation with both sides audible.

## Recovery progress review

Save a plan or open one from saved history to reveal the progress panel. Enter totals for a complete review period, cancellation rate and the current stockout count. Confirm comparable products and cancellation definitions, mark completed actions and save notes. The comparison normalises revenue and orders per day against a snapshot of the assignment's current 30-day baseline. Cancellation changes are percentage points; stockouts are point-in-time counts. Old plans use an explicitly labelled mock baseline fallback.

Reviews persist with the plan and appear in export/history. Discuss this plan with Asha starts or continues a voice review using the get_plan_progress tool. No metrics are fabricated and completing actions alone does not establish recovery. Mixed signals are labelled as such. No automatic calls, reminders or Snapdeal integration are introduced.

## Response latency

The live session uses a 650 ms speech-end silence threshold and 40 ms PCM packets captured on an AudioWorklet thread (2048-frame fallback buffers) with an interactive audio context. Brief ordinary answers do not trigger research; new external claims and final researched recommendations still do. Previously read public pages are reused for 10 minutes (retrieval timestamps remain visible), and duplicate full research payloads are omitted from voice tool responses. Original evidence remains in the interface and saved plan. The voice call stops waiting for a direct article read after five seconds. Built-in Google Search and provider load can still add latency. No fixed response-time guarantee is made.

## Word plan documents

Ask Asha to put the plan in a document, or click Word document below the plan. The app generates an actual DOCX file with summary, custom actions, owners, timing, measures, follow-up, attached source links and the latest progress review when available. A Download Word document link appears on screen. Draft export works before agreement and is explicitly labelled as a draft; it does not save or approve the plan. JSON export remains available for saved data. Files are generated in memory and downloaded locally, not emailed or uploaded. The server generates a small standards-based OOXML ZIP package without third-party runtime dependencies.

The tested 2.5 native-audio model now uses a zero-token thinking budget to prioritise voice latency; newer models do not inherit this setting. The interface shows an approximate reply-start time based on local microphone activity (background noise can affect it). A matching audio-configuration or transient connection error triggers at most one fresh-session reconnect; quota and permission failures do not. The reconnect retains drafts and documents and asks the seller to repeat their latest question instead of replaying saves or exports. This is a recovery mechanism, not a guarantee against upstream preview-model failures.

## Input handling and recording

A local microphone indicator responds to captured audio immediately, independently of Google's transcript. During tool lookups and short network backpressure, up to five seconds of microphone audio is queued in browser memory and sent in order afterwards. If voiced input exceeds that bound, a visible message asks the seller to repeat it; the app does not silently imply it heard everything. Raw audio is not written to the server. AudioWorklet capture uses exact 16 kHz output with continuous sample-rate conversion; an older-browser fallback remains.

Use Windows Snipping Tool or OBS to record the application window with microphone and system audio enabled. Use a headset, record for 1–2 minutes and play it back to verify both voices. There is no built-in screen recorder in this build.

The submission archive is produced from an explicit source-file allowlist; it excludes .env, account history, browser profiles, recordings and screenshots. The recipient needs Node.js 22+ and their own Gemini API key, or a live demonstration with the author. Never include a working secret in the archive.

For the full Windows Chrome audio integration check, run `npm run test:browser`. It uses local synthetic speech and an isolated database, and may fail when the upstream preview voice model disconnects. See docs/VALIDATION.md for the observed successes and remaining limits; a final human recording is still required.

Run `npm run test:browser -- --latency` to repeat the same short spoken prompt for up to 12 turns in one Gemini session. It reports approximate time to first audio, first transcript timing and application tool wait for each reply. This uses Gemini quota and synthetic speech.

Run `npm run test:browser -- --conversation` to replay the stockouts and cancellations conversation through an unsaved plan draft. Use `npm run test:browser -- --medium` to exercise conversion advice under pricing and photo constraints, then switch the conversation to sizing-related returns.

The browser keeps listening between turns. After sending roughly one second of quiet audio, it signals the end of that audio stream and stops uploading idle frames. When sound returns, it sends up to 200 ms of preceding audio before the new audio so the start of speech is retained.

The research section stays open. After asking a business question, use Ask Asha for relevant research if you want a specific evidence check. Findings are labelled with the full question, and the interface announces when source-backed research or search suggestions are shared. The source-reading tool tells the model that sharing succeeded only after the card is rendered. Initial account data is included in the session to avoid a redundant metrics lookup. Understanding and research states are visible while the model works; these indicators do not guarantee a particular response time.
