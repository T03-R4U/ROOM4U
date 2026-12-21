# PA5 backend handoff

All routes below are relative to `/api/v1`. Send `Authorization: Bearer <Firebase ID token>`. For JSON requests set `Content-Type: application/json`. Firebase sign-in and sign-out are handled by the browser; `/me` returns the PostgreSQL profile and application role. IDs are UUIDs, timestamps are ISO 8601 instants, and the UI displays them in Asia/Ho_Chi_Minh.

## Ngân — API integration

| Method and route | Access | Input / success |
| --- | --- | --- |
| GET `/me` | Both | Own account profile; `role` is `Student` or `Administrator`. |
| GET `/rooms` | Both | Optional `date=YYYY-MM-DD`, `groupSize`, repeated `equipmentCodes`, `page`, `pageSize`. All requested equipment codes must match. Dates add `hasAvailability` for a bookable 30-minute start. |
| GET `/rooms/:id` | Both | Room DTO with equipment and current `displayStatus`. Pass the room UUID. Unknown UUID returns `404`. |
| GET `/rooms/:id/schedule` | Both | Required `date`. Returns `{roomId,date,state,intervals}`; each interval has only `roomId,startAt,endAt,type` (`approved_booking` or `maintenance_block`). Intervals can span the selected day boundary. |
| POST `/requests` | Student | Body below. `201 Pending` on first submission, `200` with current status on exact retry. |
| GET `/requests/mine` | Student | Optional `status` and pagination; only current Student's requests. |
| GET `/requests/:id` | Owner or Admin | Request DTO with requester profile and ordered `history`. |
| POST `/requests/:id/cancel` | Owner or Admin | Student can cancel own Pending/Approved before start; Admin can cancel Approved before start with `{"reason":"..."}`. |
| GET `/admin/requests` | Admin | `status` defaults to `Pending`. Pass `all` or one of `Pending`, `Approved`, `Rejected`, `Cancelled`. Pagination supported. Uses the shared detail route above. |
| POST `/admin/requests/:id/approve` | Admin | Approves current eligible Pending, no body needed. |
| POST `/admin/requests/:id/reject` | Admin | `{"reason":"..."}`; a past Pending can still be rejected. |
| GET `/admin/rooms` | Admin | Optional `q`, `floor`, `status`, pagination. Returns `asOf` and unfiltered `summary` with `total,active,underMaintenance,suspended`. |
| POST `/admin/rooms` | Admin | `201`; required `code,name,capacity`; optional `floor,description,equipmentCodes,photoRef`. Defaults to active. |
| PATCH `/admin/rooms/:id` | Admin | Same fields, omitted values preserved. An empty equipment array clears equipment. |
| POST `/admin/rooms/:id/suspend`, `/resume` | Admin | Returns `id,state,requestId,retained`. Counts in `retained.pending` and `retained.approved` cover requests ending after the decision time. FR-22/23 preserve both states, history and maintenance. Suspended intake blocks submission and approval. |
| GET/POST `/admin/rooms/:id/maintenance` | Admin | GET paginates retained blocks. POST takes `{startAt,endAt,reason}` and returns `201`. |
| GET `/admin/maintenance` | Admin | All rooms, including removed blocks. Optional `roomId`, `state=active\|removed`, `from`, `to`, `page` and `pageSize`. |
| POST `/admin/maintenance/:id/remove` | Admin | Returns retained block with `state: removed`. Only active future blocks can be removed. |
| GET `/admin/availability/summary` | Admin | S08 snapshot. Optional `date=YYYY-MM-DD` and `time=HH:mm` in Vietnam local time. Returns `{asOf,summary}`. |

List envelope: `{items,total,page,pageSize}` (page starts at 1; default 20, max 100 per page). Room DTOs include `equipmentCodes,equipmentDescription,state` and list `displayStatus` (`active`, `under_maintenance` or `suspended`). For the ADR-005 code-to-label mapping, see [ADR-005](../../../docs/design/adr/adr-005-ui-data-contracts.md). `photoRef` is a preloaded asset reference, e.g. `fixture-r02.jpg`. Configure matching references via `ROOM_PHOTO_REFS` and resolve them in the UI asset catalog. Omission in PATCH retains the current value; null or blank requests the placeholder. Keep confirmations in the UI for the applicable mutations.

Room codes such as `R02` are display identifiers. Use `id` from a room DTO for URL paths and `roomId` filters. The new reads take query parameters and have no request body. All return `200` on success. Malformed UUIDs, dates, filters or pagination return `422`; requests outside the caller's role return `403`.

Room detail response:

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "code": "R02",
  "name": "Phòng học nhóm R02",
  "floor": "Tầng 2",
  "capacity": 6,
  "description": null,
  "state": "active",
  "photoRef": "fixture-r02.jpg",
  "equipmentCodes": ["WHITEBOARD"],
  "equipmentDescription": "Bảng trắng",
  "displayStatus": "active"
}
```

For the system maintenance list, `from` and `to` are ISO 8601 timestamps with explicit offsets, preferably UTC `Z` in query strings. A block is returned if it overlaps the requested half-open range `[from,to)`. Either boundary can be omitted. Results are sorted by start time then ID. The response adds room code/name and creator/remover display names to the existing maintenance fields:

```json
{
  "items": [{
    "id": "22222222-2222-4222-8222-222222222222",
    "roomId": "11111111-1111-4111-8111-111111111111",
    "roomCode": "R02",
    "roomName": "Phòng học nhóm R02",
    "startAt": "2030-07-02T03:00:00Z",
    "endAt": "2030-07-02T04:00:00Z",
    "reason": "AC maintenance",
    "state": "active",
    "createdBy": "44444444-4444-4444-8444-444444444444",
    "createdByName": "Admin A",
    "createdAt": "2030-07-01T01:00:00Z",
    "removedBy": null,
    "removedByName": null,
    "removedAt": null
  }],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

Call `/admin/availability/summary` without parameters for the current test or release clock. Pass `date` to choose another day, with local `time` defaulting to `08:00` if omitted. For example, `?date=2030-07-02&time=14:00` returns:

```json
{
  "asOf": "2030-07-02T07:00:00.000Z",
  "summary": { "total": 4, "available": 1, "inUse": 1, "underMaintenance": 1, "suspended": 1 }
}
```

Each room counts once. Suspended status takes precedence. Active rooms with an Approved booking or active maintenance at `asOf` count under `inUse` or `underMaintenance` respectively. Pending requests and removed blocks do not occupy a room. `available` describes an unoccupied active room at that instant. Use booking rules and the room schedule to decide whether a new request can be submitted. The existing S07 `/admin/rooms` summary still describes operational room status.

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

The Admin queue and Student list already include `roomId`, `roomCode`, `roomName`, `status`, `startAt`, `endAt`, `groupSize`, `purpose`, `note`, `createdAt`, `updatedAt`, `requester` and `requiresApproval` with the request `id`. Load `GET /requests/:id` for ordered `history`, including the event `reason` for rejection and Admin cancellation. This keeps history off the paged list and preserves its existing response.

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

### S03 and S06 schedule conflicts

`POST /requests` and `POST /admin/requests/:id/approve` return HTTP 409 with `error.code = SCHEDULE_CONFLICT` for overlapping occupied periods. Intervals are ordered by start time. Adjacent periods do not overlap. The following example shows the Admin response for two intervals.

```json
{
  "error": {
    "code": "SCHEDULE_CONFLICT",
    "message": "Khoảng thời gian không còn phù hợp.",
    "conflicts": [
      {
        "kind": "approved_booking", "bookingRequestId": "11111111-1111-4111-8111-111111111111",
        "startAt": "2030-07-02T07:00:00.000Z", "endAt": "2030-07-02T07:30:00.000Z",
        "groupSize": 4, "purpose": "GROUP_STUDY", "status": "Approved"
      },
      {
        "kind": "maintenance_block", "maintenanceBlockId": "22222222-2222-4222-8222-222222222222",
        "startAt": "2030-07-02T07:30:00.000Z", "endAt": "2030-07-02T08:00:00.000Z",
        "reason": "AC maintenance"
      }
    ],
    "requestId": "33333333-3333-4333-8333-333333333333"
  }
}
```

Student submissions return only `kind`, `startAt` and `endAt` per interval. Preserve the form and prompt for another time. If the database exclusion constraint catches a concurrent write, the array can be empty. Show the message and refresh the schedule. A failed approval leaves the request Pending.

### S08 usage history

Admin `GET /admin/availability/usage?from=2030-07-01&to=2030-07-07` takes inclusive Vietnam calendar dates, up to 42 days. It returns `{asOf, intervals: [{roomId, type, startAt, endAt}]}`. Types are `approved_booking`, `maintenance_block` and `suspended`. Clip intervals to the displayed date. Open suspensions end at `asOf` in this view. Display current intake status separately from history. Retained bookings can overlap intake suspensions.

## Thông — fixture #69

Rebuild the test template with migrations 001–003 and rerun runtime grants before testing S08. Template reset needs no further setup. For #79 at `d6909f1` using **inplace** reset, run the following once as fixture owner after installing the fixture and before the first test, from `src/backend`. This test-only hook clears suspension history in the same transaction as the fixture reset. Skip it once #79 includes `public.room_suspensions` in its reset.

```sh
psql -d room4u_func -f scripts/fixture-suspension-reset.sql
```


Use the [fixture branch](https://github.com/T03-R4U/ROOM4U/tree/test/69-pa4-fixture/tests/fixture) in a separate checkout, with `BACKEND_DIR` pointing to this backend. Create the PostgreSQL migrator and runtime logins first, then run `node scripts/fixture.mjs build` with the real migrations. The updated fixture at `d6909f1` applies the backend runtime grant script before cloning F0 and grants separate read access to `test_support`.

Point the backend at `room4u_func` (or a dedicated database named `room4u_func_...`) using the runtime login. Set `ROOM4U_PROFILE=test`, `ROOM_PHOTO_REFS=fixture-r02.jpg`, the real Firebase test project ID and any applicable UI origin. This profile refuses a production process or an unrelated database name. It uses `test_support.clock.fixed_at` for decisions, with the current statement time as fallback when NULL. Release uses wall time and ignores test hooks.

- Seed `TC-15 A4b` with the fixture CLI. Approval must return `409 BOOKING_INELIGIBLE`; the 7-day + 1 second interval leaves the request Pending.
- For TC-30, seed then run `node scripts/fixture.mjs fault approve`, call approval and expect `500 INTERNAL_ERROR`. Compare PRE/POST and run `fault off`. Supported operation names: `submit,approve,reject,cancel,room_create,room_update,suspend,resume,maintenance,maintenance_remove`. The API role can read the hook. Configure it through the fixture CLI as owner.
- The migration uses the PA3 column names expected by #69 and lower-case `active/suspended` for rooms, `active/removed` for maintenance, and `Pending/Approved/Rejected/Cancelled` for requests. The updated fixture seeds Admin-generated cancellation as `Pending → Approved → Cancelled`, with the reason on the last event and no occupancy for the cancelled booking.
- Use separate Firebase sessions for S-A/S-B/A-A/A-B. Until real test UIDs are provisioned, placeholder accounts cannot sign in. Keep room asset mapping, case IDs and PRE/POST snapshots with the case run, without credentials or ID tokens.

## Long — build, migration and recovery

From `src/backend`: `npm ci`, `npm test`, `npm run coverage`, and `npm run build`. For a clean PostgreSQL DB run `npm run migrate` twice (second run is a no-op). A DB upgraded from #66 only applies migration 002. The migration needs PostgreSQL with `btree_gist`. Apply the runtime grants after migrating, and keep separate URLs and logins for runtime and migrations. Include `dist/` and `migrations/` in the build artifact. Run `npm start` using the configuration in the [backend README](../README.md).

For CI integration use a fresh `room4u_test` or `room4u_test_...` DB. Set `TEST_DATABASE_URL` to its owner URL after migrations and `TEST_RUNTIME_DATABASE_URL` to the restricted runtime URL after applying grants. Run `npm run test:integration` or `npm run coverage:integration` to also report statement and branch coverage for the booking modules. The suite creates synthetic rows and test support tables on the disposable DB and uses an injected Firebase verifier. Archive `coverage/coverage-summary.json` as evidence.

Before release migration/deployment, back up to a restricted location with `pg_dump -Fc -d <database> -f <backup-file>`. For the restore drill, create a separate clean DB with the required owner and extension support, restore with `pg_restore --exit-on-error --no-owner -d <restore-db> <backup-file>`, then apply runtime grants. Compare room, request, event, occupancy and maintenance counts/IDs with the backup inventory. Record the backup point, elapsed time and smoke results before switching any active service. Fixture resets are for DS-FUNC only.
