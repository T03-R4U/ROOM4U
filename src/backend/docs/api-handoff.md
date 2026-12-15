# PA5 backend handoff

All routes below are relative to `/api/v1`. Send `Authorization: Bearer <Firebase ID token>`. For JSON requests set `Content-Type: application/json`. Firebase sign-in and sign-out are handled by the browser; `/me` returns the PostgreSQL profile and application role. IDs are UUIDs, timestamps are ISO 8601 instants, and the UI displays them in Asia/Ho_Chi_Minh.

## Ngân — API integration

| Method and route | Access | Input / success |
| --- | --- | --- |
| GET `/me` | Both | Own account profile; `role` is `Student` or `Administrator`. |
| GET `/rooms` | Both | Optional `date=YYYY-MM-DD`, `groupSize`, repeated `equipmentCodes`, `page`, `pageSize`. All requested equipment codes must match. Dates add `hasAvailability` for a bookable 30-minute start. |
| GET `/rooms/:id/schedule` | Both | Required `date`. Returns `{roomId,date,state,intervals}`; each interval has only `roomId,startAt,endAt,type` (`approved_booking` or `maintenance_block`). Intervals can span the selected day boundary. |
| POST `/requests` | Student | Body below. `201 Pending` on first submission, `200` with current status on exact retry. |
| GET `/requests/mine` | Student | Optional `status` and pagination; only current Student's requests. |
| GET `/requests/:id` | Owner or Admin | Request DTO with requester profile and ordered `history`. |
| POST `/requests/:id/cancel` | Owner or Admin | Student can cancel own Pending/Approved before start; Admin can cancel Approved before start with `{"reason":"..."}`. |
| GET `/admin/requests` | Admin | `status` defaults to Pending, pagination supported. Uses the shared detail route above. |
| POST `/admin/requests/:id/approve` | Admin | Approves current eligible Pending, no body needed. |
| POST `/admin/requests/:id/reject` | Admin | `{"reason":"..."}`; a past Pending can still be rejected. |
| GET `/admin/rooms` | Admin | Optional `q`, `floor`, `status`, pagination. Returns `asOf` and unfiltered `summary` with `total,active,underMaintenance,suspended`. |
| POST `/admin/rooms` | Admin | `201`; required `code,name,capacity`; optional `floor,description,equipmentCodes,photoRef`. Defaults to active. |
| PATCH `/admin/rooms/:id` | Admin | Same fields, omitted values preserved. An empty equipment array clears equipment. |
| POST `/admin/rooms/:id/suspend`, `/resume` | Admin | Returns `id,state,requestId`; schedule/history preserved. |
| GET/POST `/admin/rooms/:id/maintenance` | Admin | GET paginates retained blocks. POST takes `{startAt,endAt,reason}` and returns `201`. |
| POST `/admin/maintenance/:id/remove` | Admin | Returns retained block with `state: removed`. Only active future blocks can be removed. |

List envelope: `{items,total,page,pageSize}` (page starts at 1; default 20, max 100 per page). Room DTOs include `equipmentCodes,equipmentDescription,state` and list `displayStatus` (`active`, `under_maintenance` or `suspended`). For the ADR-005 code-to-label mapping, see [ADR-005](../../../docs/design/adr/adr-005-ui-data-contracts.md). `photoRef` is a preloaded asset reference, e.g. `fixture-r02.jpg`. Configure matching references via `ROOM_PHOTO_REFS` and resolve them in the UI asset catalog. Omission in PATCH retains the current value; null or blank requests the placeholder. Keep confirmations in the UI for the applicable mutations.

Booking POST example (use the current fixture's room UUID and date):

```json
{
  "roomId": "11111111-1111-4111-8111-111111111111",
  "startAt": "2030-07-02T14:00:00+07:00",
  "durationMinutes": 60,
  "groupSize": 4,
  "purpose": "GROUP_STUDY",
  "note": null,
  "submissionKey": "22222222-2222-4222-8222-222222222222"
}
```

A new request returns its `id,status,startAt,endAt,groupSize,purpose,note,requiresApproval` and `requestId`. Pending leaves the interval free. Reuse the same submission key and normalized payload when retrying a lost response. Changing the payload requires a new key for a new logical submission. After approve/cancel/maintenance operations, refresh the affected records and schedule.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Giá trị không hợp lệ.",
    "fieldErrors": { "groupSize": "Giá trị không hợp lệ." },
    "requestId": "33333333-3333-4333-8333-333333333333"
  }
}
```

Use field feedback for `422`, including TC-04 search with `groupSize=1.5`. `401` requests sign-in, `403` denies role/ownership, `404` is an unknown resource, and `503` is a dependency/lock failure. For `409`, refresh state; codes include `STALE_STATE`, `ROOM_SUSPENDED`, `BOOKING_INELIGIBLE`, `SCHEDULE_CONFLICT`, `CAPACITY_CONFLICT`, `ROOM_CODE_CONFLICT` and `SUBMISSION_KEY_CONFLICT`. S08 maintenance creation uses `error.conflicts` with `{kind:"approved_booking",bookingRequestId,startAt,endAt}` for overlapping Approved bookings; if none overlap, it returns the first overlapping maintenance block as `{kind:"maintenance_block",maintenanceBlockId,startAt,endAt}`. Open the booking detail to cancel separately if eligible.

## Thông — fixture #69

Use the [fixture branch](https://github.com/T03-R4U/ROOM4U/tree/test/69-pa4-fixture/tests/fixture) in a separate checkout, with `BACKEND_DIR` pointing to this backend. Create the PostgreSQL migrator and runtime logins first. Run `node scripts/fixture.mjs build` with the real migrations and apply `scripts/grant-runtime.sql` from this backend as the migration owner. Grant business-table privileges on the F0 template as well when using template resets, so recreated DS-FUNC databases inherit them. The fixture SQL grants read access to `test_support` separately.

Point the backend at `room4u_func` (or a dedicated database named `room4u_func_...`) using the runtime login. Set `ROOM4U_PROFILE=test`, `ROOM_PHOTO_REFS=fixture-r02.jpg`, the real Firebase test project ID and any applicable UI origin. This profile refuses a production process or an unrelated database name. It uses `test_support.clock.fixed_at` for decisions, with the current statement time as fallback when NULL. Release uses wall time and ignores test hooks.

- Seed `TC-15 A4b` with the fixture CLI. Approval must return `409 BOOKING_INELIGIBLE`; the 7-day + 1 second interval leaves the request Pending.
- For TC-30, seed then run `node scripts/fixture.mjs fault approve`, call approval and expect `500 INTERNAL_ERROR`. Compare PRE/POST and run `fault off`. Supported operation names: `submit,approve,reject,cancel,room_create,room_update,suspend,resume,maintenance,maintenance_remove`. The API role can read the hook. Configure it through the fixture CLI as owner.
- The migration uses the PA3 column names expected by #69 and lower-case `active/suspended` for rooms, `active/removed` for maintenance, and `Pending/Approved/Rejected/Cancelled` for requests. For TC-11/12/29, adjust Admin-generated Cancelled history to `Pending → Approved → Cancelled` with the reason on the last event. Student-owner cancellation can go directly from Pending. The seed should leave no occupancy for a Cancelled row.
- Use separate Firebase sessions for S-A/S-B/A-A/A-B. Until real test UIDs are provisioned, placeholder accounts cannot sign in. Keep room asset mapping, case IDs and PRE/POST snapshots with the case run, without credentials or ID tokens.

## Long — build, migration and recovery

From `src/backend`: `npm ci`, `npm test`, `npm run coverage`, and `npm run build`. For a clean PostgreSQL DB run `npm run migrate` twice (second run is a no-op). A DB upgraded from #66 only applies migration 002. The migration needs PostgreSQL with `btree_gist`. Apply the runtime grants after migrating, and keep separate URLs and logins for runtime and migrations. Include `dist/` and `migrations/` in the build artifact. Run `npm start` using the configuration in the [backend README](../README.md).

For CI integration use a fresh `room4u_test` or `room4u_test_...` DB. Set `TEST_DATABASE_URL` to its owner URL after migrations and `TEST_RUNTIME_DATABASE_URL` to the restricted runtime URL after applying grants. Run `npm run test:integration` or `npm run coverage:integration` to also report statement and branch coverage for the booking modules. The suite creates synthetic rows and test support tables on the disposable DB and uses an injected Firebase verifier. Archive `coverage/coverage-summary.json` as evidence.

Before release migration/deployment, back up to a restricted location with `pg_dump -Fc -d <database> -f <backup-file>`. For the restore drill, create a separate clean DB with the required owner and extension support, restore with `pg_restore --exit-on-error --no-owner -d <restore-db> <backup-file>`, then apply runtime grants. Compare room, request, event, occupancy and maintenance counts/IDs with the backup inventory. Record the backup point, elapsed time and smoke results before switching any active service. Fixture resets are for DS-FUNC only.
