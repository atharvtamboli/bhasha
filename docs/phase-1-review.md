# Phase 1 self-review

| Severity | Finding | Improvement and evidence |
| --- | --- | --- |
| High | Checking the answer endpoint alone could allow an untaught phrase to appear as a distractor. | The server waits for every item in the unit to reach the quiz stage before returning a quiz. The integration suite completes six units and checks the gate throughout. |
| High | Learner identity could be forged if the API trusted IDs submitted by the browser. | The API accepts an HTTP-only opaque guest cookie or a Supabase access token validated against the provider. Merge and deletion have API coverage. |
| High | Deleting a seeded item would let the bootstrap importer republish it at startup. | Persistent tombstones preserve removals. An integration test restarts the importer and checks the result. |
| High | Generated words and synthetic speech could be confused with approved material. | Every seeded item carries AI-generated status, and replacement audio clears the official status until review. |
| High | Public contributor audio requires durable consent and deletion across storage. | Uploads require explicit consent and record a timestamp. Editors can revoke a linked clip and delete its stored object. Test coverage exercises this with a substitute encoder and local storage. Versioned bucket retention still needs a deletion policy. |
| Medium | A wrong answer could repeat immediately while other questions remain. | The server prioritizes unanswered items, and an integration test confirms the missed item moves behind them. |
| Medium | Fixed minutes per answer would report misleading study time. | The goal counts elapsed lesson interaction time in bounded intervals and groups it by Asia/Kolkata day. |
| Medium | The first shell bundled authentication code for every guest. | The Supabase module now loads only when public auth configuration is present. |
| Medium | Development hot reload made end-to-end runs unreliable in this environment. | Playwright now starts the production build and accepts isolated local ports. |
| Medium | Script learners needed more than seeing a whole phrase. | Added ordered character groups and optional copying practice. Full writing assessment remains outside the current implementation. |

Native review must cover all 210 lexical items, the 60 loanword entries, their meanings and Devanagari readings, the respect prompts, and any generated audio. Pay particular attention to medical and emergency phrases, Telugu kinship distinctions, and how familiar terms sound when used with strangers.

