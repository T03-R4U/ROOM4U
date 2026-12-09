# Room4U backend — issue #66

This slice implements the Express API, PostgreSQL account storage, and Firebase ID token authentication for `GET /api/v1/me`. The API uses the role stored in PostgreSQL. The first migration creates the PA3 §6 `users` table and the runner records applied files in `schema_migrations`. Booking and approval belong to #70. The remaining APIs belong to #72.

## Run locally

Requirements: Node.js 22 or newer, npm, a dedicated PostgreSQL database, and the Firebase test project ID. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`. Run from the repository root:

```powershell
Set-Location src/backend
Copy-Item .env.example .env
# Fill in .env for your local environment, then:
npm ci
npm run build
npm run migrate
npm start
```

Create an empty database (for example, `room4u_dev`) owned by a migration login. Create a separate runtime login. Set `MIGRATION_DATABASE_URL` and `DATABASE_URL` accordingly. After migration, run these grants as the owner on that database (replace the role name if needed):

```sql
GRANT CONNECT ON DATABASE room4u_dev TO room4u_app;
GRANT USAGE ON SCHEMA public TO room4u_app;
GRANT SELECT ON TABLE public.users TO room4u_app;
```

The runtime login needs only read access to `users` for #66. Provision accounts separately using a setup login with write access. Rerunning the migration is safe. Keep existing numbered migration files unchanged once applied. PostgreSQL must be reachable and the runtime login must be able to read `public.users` before the server starts.

Ask the Firebase test project owner to enable Email/Password, provision or authorize creation of the test identities, and provide their UIDs and matching project ID. Ngân needs the Firebase **web app config** for the same project. The server uses Firebase Admin to verify the signature, expiry and project of browser ID tokens; verification is initialized with `FIREBASE_PROJECT_ID` and uses Google's public signing keys. If the environment requires an approved Application Default Credentials setup, ask the owner to arrange it (for a credential file, set `GOOGLE_APPLICATION_CREDENTIALS` to its path outside the repo). Keep any credential files, actual passwords, tokens and `.env` out of Git. The server expects the real Firebase test project and rejects emulator configuration.

## Ngân — login integration

Sign in using the Firebase browser SDK, call `getIdToken()` for the signed-in user, then send `Authorization: Bearer <ID_TOKEN>` to `GET /api/v1/me`. Set `WEB_ORIGIN` to the exact origin of the UI when running the UI on a separate local server. Leave it unset for a same-origin setup or an API proxy.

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
- For a migration check, point `MIGRATION_DATABASE_URL` at a disposable PostgreSQL database and run `npm run migrate` twice. The second run should report no pending migrations.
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

For the full F0 seed/reset, add R02, R03 and R04 when their schema lands. F0 has no bookings, booking events, occupancy or maintenance. Restore the dedicated functional database to F0 before each case/variant, add the case seed, and record actual IDs in the run manifest. Keep DS-PERF and DS-REST separate from DS-FUNC and demo data. The #66 migration supports the account portion of F0; room fixtures, fixed clock, persistence-failure hook, and baseline reset automation are follow-up work.
