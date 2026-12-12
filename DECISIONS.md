# Architecture decisions

## 001. Keep the teaching gate on the API
The ordered lesson state and mastery belong to the database. A quiz is returned only after every candidate answer in its unit has been taught. Item ordering and identifiers come from content, which keeps the quiz engine independent of Tamil and Telugu.

## 002. Keep guest sessions separate from account sessions
A random HTTP-only guest token maps to a hashed learner ID. The API validates account tokens with Supabase and merges progress transactionally. Merge takes the furthest stage and preserves mastery without double-awarding XP.

## 003. Treat review status as part of content
Draft renderings are visible with their status. Editors can correct text, upload audio or create synthetic clips. Editing assessed text invalidates prior mastery for that item. Learner recordings are unnecessary for this phase.

## 004. Use a local fallback for development
Compose uses PostgreSQL. A SQLite fallback supports a single-machine setup and automated tests. SQLAlchemy applies the versioned initial schema and imports content in a transaction. Audio can use local storage or an S3-compatible bucket.

