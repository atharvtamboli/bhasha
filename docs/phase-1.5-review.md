# Phase 1.5 report

## Scope

- Course progress follows the order in `content/journeys.json`. Tamil and Telugu each have 5 legs, 10 units and 40 nodes. Bengaluru is a one-unit preview driven by the same configuration. Unit and lexical item IDs retain their Phase 1 values.
- Every unit has 4/3/3 teaching cards across three lessons and a checkpoint. Attempts have a fixed base of 12 questions in a lesson and 10 in a checkpoint or placement test. Lesson retries can add up to three questions.
- `/journey` supplies Continue, unlock states and stamps. `/session` persists the active plan and position. The Pages client uses the same rule contract with browser-local storage.
- Presenting a meaning uses the learner’s selected source language and Hindi wording preference. Optional Ghoomar and profile settings stay available.
- The legacy API routes remain available for Phase 1 clients. Course navigation uses the guided routes.

## Review

| Area | Check |
| --- | --- |
| Teaching gate | Lessons deliver Meet and Recall before any question. Earlier taught and placement-known items can appear as distractors. Checkpoints require the unit’s items to be taught. |
| Accuracy | Original questions determine stars and assessment thresholds. Retry questions provide practice and cannot inflate a score. |
| Progress | Question keys carry an attempt seed and card position. The server serializes writes and rejects stale submissions. Pages persists the complete attempt in the current browser. |
| Script and audio | Tamil and Kannada familiar script are hidden. Telugu uses explicit grapheme mapping with approximate short vowels. Build-time speech is espeak-ng TTS, marked unreviewed. |
| Native review | Example prompts, spoken wording, romanization, cognates, familiar Telugu readings and TTS all need native validation. Prioritize the revised greeting, police and caution phrases and the emergency unit. |

## Ten-minute manual check

**Set up first.** Open the Pages build in two separate browser profiles, one for Tamil and one for Telugu. Select English as the language you learn through so the prompts below match. In each profile, complete Greetings and reach Numbers, Lesson 3 by completing Numbers lessons 1 and 2. This setup is outside the ten minutes. For the full-stack check, use separate guest browser profiles and repeat the same flow.

| Time | Tamil | Telugu |
| --- | --- | --- |
| 0:00–0:30 | Verify the first leg is Chennai Central. Continue opens Unit 2, Lesson 3. | Open the second profile and verify the first leg is Secunderabad Station. Continue also opens Unit 2, Lesson 3. |
| 0:30–4:15 | Walk the three Meet and Recall cards. Play a TTS clip, reveal a phrase and rate recall. Answer the 12 questions. Deliberately miss one early question. Reload on a visible question and check that its prompt, options and position are identical. Finish the extra retry and verify the accuracy, XP, stars, word replay and streak. | |
| 4:15–8:00 | | Walk the same flow through the full Telugu Numbers lesson. Quit during Warm-up, use Continue and check that the same question reappears. Confirm a **Listen and choose** question plays bundled Telugu audio. Finish and check the summary. |
| 8:00–10:00 | Select Next and answer at least eight checkpoint questions correctly. Select Quit after the result, verify the next unit is current and open Main to confirm the Chennai Central stamp. | Pass the same checkpoint. Verify the next unit is Charminar bazaar and open Main to confirm the Secunderabad Station stamp. |

For the failure path, answer seven checkpoint questions correctly in a fresh staging profile and verify the same checkpoint remains current and no stamp appears. For placement, get 8/10 then 9/10 on an unlocked unit and verify only the second result advances the path.
