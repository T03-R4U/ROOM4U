# Room4U backend

The backend covers Firebase sign-in integration (#66), room search/schedule, booking submission and approval (#70), and the remaining PA5 Student/Admin operations (#72). See the [API and integration handoff](docs/api-handoff.md) for all routes, payloads and PA4 fixture commands.

## Run locally

Requirements: Node.js 22.12+ (or a newer major), npm, a dedicated PostgreSQL database, and the Firebase test project ID. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`. Run from the repository root:

```powershell
Set-Location src/backend
Copy-Item .env.example .env
# Fill in .env for your local environment, then:
npm ci
npm run build
npm run migrate
# Apply the runtime grants below before starting.
npm start
```

Create an empty database (for example, `room4u_dev`) owned by a migration login. Create a separate runtime login. Set `MIGRATION_DATABASE_URL` and `DATABASE_URL` accordingly. PostgreSQL must make `btree_gist` available to the migration owner. Run the first three npm commands, then apply grants as the database owner before `npm start`. Use your own connection settings for `psql`:

```sh
psql -h 127.0.0.1 -U room4u_migrator -d room4u_dev -v runtime_role=room4u_app -f scripts/grant-runtime.sql
```

The runtime login can read `users`, append booking events and perform the permitted room, booking and maintenance writes. Provision accounts separately using a setup login. Rerunning the migration is safe. Keep existing numbered migration files unchanged once applied.

Ask the Firebase test project owner to enable Email/Password, provision or authorize creation of the test identities, and provide their UIDs and matching project ID. Ngân needs the Firebase **web app config** for the same project. The server uses Firebase Admin to verify the signature, expiry and project of browser ID tokens; verification is initialized with `FIREBASE_PROJECT_ID` and uses Google's public signing keys. If the environment requires an approved Application Default Credentials setup, ask the owner to arrange it (for a credential file, set `GOOGLE_APPLICATION_CREDENTIALS` to its path outside the repo). Keep any credential files, actual passwords, tokens and `.env` out of Git. The server expects the real Firebase test project and rejects emulator configuration.

## Ngân — login integration

Sign in using the Firebase browser SDK, call `getIdToken()` for the signed-in user, then send `Authorization: Bearer <ID_TOKEN>` to `GET /api/v1/me`. Set `WEB_ORIGIN` to the exact origin of the UI when running the UI on a separate local server. The local example uses `WEB_ORIGIN=http://127.0.0.1:5000` for the frontend and `PORT=3000` for Express. If your browser shows localhost, use `http://localhost:5000` instead. Restart the API after changing the environment. Use the actual HTTPS frontend origin on staging. Leave it unset for a same-origin setup or an API proxy.

For existing databases run `npm run build`, `npm run migrate`, then reapply `scripts/grant-runtime.sql` as owner before restarting. Startup checks migration 003 and the runtime privileges for reading, opening and closing suspension intervals. A running instance returns `503 DATABASE_SETUP_REQUIRED` when its runtime role lacks a required grant or schema table. Migration 003 records intake suspensions from this point forward. It cannot reconstruct earlier periods.

**200** — use `role` to choose the Student or Administrator view. `studentCode` and `phone` may be null.

```json
{
  "id": "38eebfdc-74ff-4a17-8f73-049deeb8513c",
  "email": "student-a@example.test",
  "fullName": "Student A",
  "role": "Student",
  "studentCode": "SA001",
  "phone": null
}
```

**401** — clear private views and prompt sign-in. A missing, invalid or expired token, or a valid UID without a Room4U account, has the same response.

```json
{
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Vui lòng đăng nhập lại.",
    "requestId": "d00c94fa-6f15-42fe-aab6-37965db59a84"
  }
}
```

**503** — show a retry state when identity verification or PostgreSQL is unavailable.

```json
{
  "error": {
    "code": "SERVICE_UNAVAILABLE",
    "message": "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại.",
    "requestId": "cb6adc1c-b0c2-45c5-a92c-018fc24cf895"
  }
}
```

Both roles can call `/me`. Sign-out is handled by the Firebase browser SDK and the UI clears private state. The endpoint does not take a password or perform a server-side session revocation.

## Long — CI and runtime handoff

- Run from `src/backend`: `npm ci` and `npm run build` require no application secrets.
- Run `npm test` and `npm run coverage` for the business rules. For integration, migrate a disposable PostgreSQL database and run `npm run test:integration` with the URLs documented in the handoff.
- Run `npm start` with `DATABASE_URL` (runtime login), `FIREBASE_PROJECT_ID`, and optionally `HOST`, `PORT`, `WEB_ORIGIN` and the approved ADC configuration above. Default listen address is `127.0.0.1:3000`.
- A build artifact must include `dist/`, `migrations/`, `package.json` and `package-lock.json` if migrations run from that artifact. Install runtime dependencies with `npm ci --omit=dev` after building.

## Thông — PA4 accounts and local fixture

Use the PA4 §3.5 test project and a dedicated functional database (DS-FUNC). The PA4 account aliases are:

| Alias | PostgreSQL role | Firebase test email | Password secret |
| --- | --- | --- | --- |
| S-A | Student | student-a@example.test | `S_A_PASSWORD` |
| S-B | Student | student-b@example.test | `S_B_PASSWORD` |
| A-A | Administrator | admin-a@example.test | `A_A_PASSWORD` |
| A-B (test only) | Administrator | admin-b@example.test | `A_B_PASSWORD` |

After migration, provision `public.users` with one row per test identity. Generate a UUID and record it in the fixture alias map. Use the actual Firebase UID for `firebase_uid`, matching synthetic `email` and `full_name`, the role above and the provisioning timestamp for `created_at`. Fill `student_code` for Students; use NULL for Administrators. `phone` can be NULL. Example for the setup login, with placeholders to replace locally:

```sql
INSERT INTO public.users (id, firebase_uid, email, full_name, student_code, phone, role, created_at)
VALUES (gen_random_uuid(), '<actual-S-A-firebase-uid>', 'student-a@example.test', 'Student A',
        'SA001', NULL, 'Student', now());
```

Use separate browser contexts or API sessions for each actor. For auth smoke checks, sign in as a Student and an Administrator and compare each returned profile with its own DB row. Check missing/invalid/expired tokens and a valid test UID without a DB row separately. Never capture real tokens in run evidence.

Use Thông's [fixture #69](https://github.com/T03-R4U/ROOM4U/tree/test/69-pa4-fixture/tests/fixture) with the real backend migrations. The test profile reads its decision clock and failure hooks. Follow the [integration handoff](docs/api-handoff.md#thông--fixture-69) for setup and the one historical transition to correct in the fixture.
