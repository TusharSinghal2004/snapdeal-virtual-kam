# Final submission checklist

## Files to submit

- `snapdeal-virtual-kam-source.zip`: runnable source with setup instructions, tests and the technology note.
- A 1–2 minute screen recording with the seller and Asha both audible. Record this separately; it is intentionally excluded from the source archive.
- The short technology note is also available separately as `docs/TECHNOLOGY_NOTE.md`.

## Record the final human demonstration

1. Run `npm start`, open `http://localhost:3000` in desktop Chrome or Edge, and use a headset.
2. Open Windows Snipping Tool screen recording (Win+Shift+R on supported versions), or OBS. Choose the app window and enable both microphone and system audio. Make a five-second test and play it back first.
3. Start a voice call. Describe the sales decline in your own words. Answer Asha's follow-up questions naturally.
4. Ask her to draft a specific recovery plan. Agree to save it only after reviewing its actions.
5. Ask for a Word document and show the generated download link. Keep the total recording between one and two minutes.
6. Stop recording, play the video and confirm both voices are clear. Save the recording. Do not submit the recording if either side is silent or the call has a visible unresolved error.

Stop between one and two minutes. Close unrelated notifications and keep the app visible. Screen recording is a separate, manual step; this build does not include an in-app screen recorder.

## Before sending

- Open the archive and confirm `.env`, API keys, seller history and browser profiles are absent.
- Include the actual recording as a separate attachment or accessible link; the ZIP alone does not meet the voice-demo submission requirement.
- Read the technology note so you can explain the model, tools, evidence limits and implementation.
- Do not describe synthetic QA speech as a human microphone demonstration. Automated testing is documented separately in `docs/VALIDATION.md`.
- The prototype does not provide automatic phone calls, real Snapdeal changes or guaranteed growth.

## Suggested submission message

Hi Sourav,

I built a Mini AI Virtual KAM that holds a voice conversation, investigates the supplied mock seller metrics, and turns the discussion into a measurable recovery plan. It also supports source-linked research, progress reviews and downloadable Word plans.

I have attached the runnable source, a short technology note and a 1–2 minute demonstration. The README includes local setup instructions; credentials are excluded from the source.

I look forward to discussing the architecture, business reasoning and tradeoffs in a live demonstration.

Replace the attachment description if you use links, and send this message only after attaching the actual recording.

Microsoft recording instructions: https://support.microsoft.com/en-us/windows/apps/use-snipping-tool-to-capture-screenshots
