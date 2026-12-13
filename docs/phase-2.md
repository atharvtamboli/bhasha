# BHASHA Phase 2 additions

- Each of the 210 target phrases has its own target-language example sentence or short exchange. The original situation remains as a support-language gloss. Teaching cards use the new examples while in-progress attempts can finish with their stored plan.
- The Sanskrit-derived cognate activity now provides 36 entries for each of Tamil, Telugu and Kannada. English loanwords remain separate. Seed content is AI-generated and pending native review.
- First lessons include a situation question using contexts from taught items. The planners reserve distinct complete option sets across choice, matching, building and retries while keeping the teaching gate.
- Sarvam Bulbul v3 is configured through the optional repository Actions secret `SARVAM_API_KEY`. The key stays in the audio-generation job. With no key, or if synthesis fails, the bundle uses eSpeak NG and records the actual provider for each clip. Docker's seed bundle uses the offline fallback by default.
- The Audio samples page plays 10 selected phrases per language. When a neural clip exists it appears beside the eSpeak rendition. The build exposes the available provider per sample and for each primary clip.

## Verification

The test suite checks the provider routing, representative Tamil/Telugu/Kannada target examples, cognate counts, distinct first-lesson options, and the API/Pages replay. The Pages workflow launches a Chromium smoke test after publishing. The smoke test waits for the audio `playing` event on the live Tamil and Telugu teaching cards, checks the 210-clip manifest and plays one sample for every language.

No Sarvam key was available for this release. The published bundle uses the labelled fallback.
