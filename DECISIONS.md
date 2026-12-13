# Architecture decisions

## 001. Keep the teaching gate on the API
The ordered lesson state and mastery belong to the database. A quiz is returned only after every candidate answer in its unit has been taught. Item ordering and identifiers come from content, which keeps the quiz engine independent of Tamil and Telugu.

## 002. Keep guest sessions separate from account sessions
A random HTTP-only guest token maps to a hashed learner ID. The API validates account tokens with Supabase and merges progress transactionally. Merge takes the furthest stage and preserves mastery without double-awarding XP.

## 003. Treat review status as part of content
Draft renderings are visible with their status. Editors can correct text, upload audio or create synthetic clips. Editing assessed text invalidates prior mastery for that item. Learner recordings are unnecessary for this phase.

## 004. Use a local fallback for development
Compose uses PostgreSQL. A SQLite fallback supports a single-machine setup and automated tests. SQLAlchemy applies the versioned initial schema and imports content in a transaction. Audio can use local storage or an S3-compatible bucket.

## 005. Use fixed, resumable lesson attempts and accuracy stars

The guided route stores each seeded plan, cursor, recall rating and result server-side. Pages stores its plan in browser-local progress. Stars reflect accuracy on the original questions. Up to three retries reinforce missed material, and hearts are no longer used by the learner interface or the guided engine. A normal lesson always completes, and a checkpoint requires 80%.

## 006. Permit one teach-before-test exception

The explicitly optional unit placement test is the single exception to teach-before-test. A score of 90% or higher marks the unit’s items `placement-known` and completes its remaining nodes. Checkpoints and regular lessons require prior teaching or placement-known status. Review eligibility returns after 24 hours, with due items preferred for mixed practice.

## 007. Keep familiar script and speech provisional

Hide familiar script for Tamil and Kannada while linguist review is pending. Telugu uses an explicit grapheme mapping with familiar Hindi letters, including approximate pronunciations of short e and o. Remove the former Unicode block shift everywhere. Use build-time eSpeak NG clips for seed phrases and label them TTS and unreviewed. Use `aa`, `ee`, and `oo` for long vowels, doubled consonants for length, Tamil `zh` for ழ, and Telugu `th` / `dh` only for genuine aspiration. Keep seed romanization and synthetic speech pending native review. English loanwords and Sanskrit-derived shared words have separate lists.

## 008. Configure routes as course data

Each full course supplies five legs in `content/journeys.json`. The Bengaluru preview supplies one leg. A leg lists stable unit IDs, existing illustration and stamp keys, and bilingual place, region and story text. Validation rejects missing or duplicated units.
