# BHASHA

Learn India, one language at a time. The Phase 1 preview teaches spoken Tamil and Telugu through Hindi or English. Bharat Yatra shows the current progress for each unit.

## Run with Docker

Use Docker with Compose and open a shell in this repository.

```sh
docker compose up --build
```

Open http://localhost:3000 and choose **Start as a guest**. PostgreSQL stores the course and lesson progress in the Compose database volume. The FastAPI docs are at http://localhost:8000/docs.

For Google sign-in and mobile OTP, copy .env.example to .env and provide SUPABASE_URL and SUPABASE_ANON_KEY. In Supabase, enable Google and configure an SMS provider for phone sign-in. Add http://localhost:3000 to the redirect allowlist. Rebuild the web image after changing public auth settings. Use HTTPS and secure cookies in hosted environments. Guest progress belongs to the guest cookie until it is merged into an account.

For content editing, set EDITOR_KEY in .env and open http://localhost:3000/admin. See admin/README.md for CSV and contributor recording instructions. Supply S3 settings to use object storage. Local media is stored in the audio volume.

Generate a sample unit of synthetic audio when the installed provider supports that language.

```sh
docker compose exec api python api/generate_audio.py --course ta --unit 1
docker compose exec api python api/generate_audio.py --course te --unit 1
```

Playback uses reviewed or draft audio where available. Missing audio has a visible fallback. The default local adapter uses eSpeak NG. Voice quality and availability depend on the installed voice. All synthetic audio needs review.

## Run without Docker

Use Python 3.11 or newer and Node 24. In one terminal:

```sh
python -m pip install -r api/requirements.txt
python -m uvicorn main:app --app-dir api
```

In a second terminal:

```sh
cd web
npm ci
npm run dev
```

The API uses SQLite when DATABASE_URL is absent. The browser stores the guest session in an HTTP-only cookie while progress stays in the database.

## Verify

```sh
python -m unittest discover -s api -v
python -m pip install pytest pytest-cov ruff
python -m pytest api --cov=engine --cov=main --cov=catalog --cov-report=term-missing --cov-fail-under=80
ruff check api
cd web
npm ci
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

## Course data

The bilingual phrase tables, journey titles, and course entries live in content. Course entries select a table and its native/romanization columns. The Hindi-to-Kannada preview uses its own ten-item table with the same importer. Preserve existing item IDs during production content upgrades. The initial seed import preserves reviewer edits and records deletions so a server restart does not republish a deleted phrase.

All seed text is AI-generated. Familiar-script readings are approximate. Review spoken wording, pronunciation, meaning, region, politeness, and usage before marking a phrase official.

## Known gaps

- Account integration requires a Supabase project, Google configuration, and an SMS provider.
- Local synthetic voices and object storage require configuration. Contributor recording is limited to the shared reviewer dashboard.
- Read & Write and Complete show progressive character groups and phrase copying. Formal placement and writing assessment remain open. The optional shared-word check gives an informal familiarity score.
- The usage step uses context prompts and the phrase itself. Richer authored example sentences, dialogues, and broader region tags remain open.
- Virasat and Mandli show their availability state. The web client handles failed requests without advancing a lesson. Offline packs and background sync remain open.
- The reviewer dashboard uses a shared secret. It supports recording consent timestamps and physical deletion of linked clips. Individual reviewer permissions, edit history, and deletion from versioned object storage need further work before public contributor access.
- Learner deletion clears BHASHA progress. Supabase identity deletion and verified parental consent are still needed for a public launch to minors.
