# PA5 backend validation

Run on December 15, 2026 with Node 24.18.1 and disposable PostgreSQL 18.6 on loopback.

| Check | Result |
| --- | --- |
| Build and npm audit | TypeScript build passed. npm audit reported zero vulnerabilities. |
| Migrations | A clean database applied 001 and 002. A second run reported no pending migrations. |
| Unit tests | Four rules tests passed, including TC-15 A4b and the role/status transition matrix. |
| HTTP integration | Six scenarios passed with the restricted runtime login and a synthetic identity verifier. The combined suite reported 11 passing tests (including the integration parent). |
| Concurrency | 100 competing-approval pairs committed exactly one approval per interval. The losing request stayed Pending with one history event. Approval versus maintenance, suspension, cancellation and capacity reduction, and cross-room submission-key contention also passed. |
| TC-30 fault hook | Arming `approve` in `test_support.fault_hook` returned 500; status, history and occupancy stayed unchanged. Approval succeeded after disarming. |
| Fixture #69 | Loaded SQL from commit `51cc1f4` over real migrations. All 60 DB-backed seed variants executed with an F0 reset before each. A4b set the expected 07:59:59 ICT clock. |
| Restore | Dumped the F0 database and restored into a separate empty local database. The fixture's `check_f0()` returned the same hash before and after. |

Statement and branch coverage from `npm run coverage:integration` (c8, compiled JavaScript):

| Module | Statements | Branches |
| --- | ---: | ---: |
| bookings | 145/149 | 60/66 |
| rooms | 176/176 | 57/65 |
| routes | 162/162 | 76/87 |
| rules | 45/45 | 38/38 |
| Booking modules combined | 528/532 (99.24%) | 231/256 (90.23%) |
| All loaded application modules | 769/800 (96.12%) | 304/358 (84.91%) |

`npm run coverage` limits the unit report to the pure rules module (100% statements and branches). The combined report includes HTTP and database scenarios; use its `coverage/coverage-summary.json` for the per-file counts. The fixture result verifies seed/reset compatibility, not execution of all PA4 system tests. Live Firebase account sign-in, UI/Playwright and staging/release verification need the team's project and environments.
