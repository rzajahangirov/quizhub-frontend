# QuizHub v2 frontend handoff

## Baseline and contract

- Frontend base `daaf7aca42b4820156c16a2b459a95335685fc2b`, backend base `3e49eba5faa7b6b088904c6081713cfc1dd8658b`. Both worktrees were clean and matched fetched main.
- Tested frontend source `8f4e2ec`. Runtime packages are unchanged. The backend baseline uses Flyway V1–V5.
- Frozen contract `2.0.0-rc.1`, SHA-256 `73D907BB4424412F88B82358F6C45AD87B0E7ED71DC24C102DC0DE1CF80A7051`. The specification is an exact copy. Planned operations do not imply implementation.
- Baseline `npm ci`, `npm test` (10) and `npm run build` passed. Baseline v1 Chrome E2E passed 2 tests against disposable PostgreSQL. Backend baseline `mvnw.cmd -o -B -ntp verify` passed 34 with 0 failures or skips.
- Handoff `npm test` (10), `npm run build` and `npm run test:e2e -- --config playwright.mock.config.ts` (5) passed. Mock journeys cover mobile student signup/practice, ranks, a numeric bank question, classroom approval and assignment publication, and host/guest live polling and reconnect. Real v2 tests require the backend phase.

| ID | Status | Handoff evidence or remaining work |
|---|---|---|
| V2-001 | DONE | Baselines, API, migration history and tests audited. OpenAPI checked in. |
| V2-002 | PARTIAL | Role-specific navigation and guest routes. Real role denial pending. |
| V2-003 | PARTIAL | Signup, player, history and resume UI. Verify real token rotation and ownership. |
| V2-004 | PARTIAL | Discover search, filters and detail. Duration and question-type filters pending. |
| V2-005 | PARTIAL | Bookmark, rating and report forms. Real eligibility pending. |
| V2-006 | PARTIAL | Create/edit/remove bank questions and copy-to-draft UI. Bank bulk operations pending. |
| V2-007 | PARTIAL | Seven authoring/player controls. Preview and real scoring need validation. |
| V2-008 | PARTIAL | Weighted and pending UI. Real scoring and thresholds pending. |
| V2-009 | PARTIAL | Published settings form. Real schedules, pass, pools and access policy pending. |
| V2-010 | PARTIAL | Practice mock, saved answers and flags. Real feedback locks and text debounce pending. |
| V2-011 | PARTIAL | Dashboard, history, goal, category and activity screens. Real data pending. |
| V2-012 | PARTIAL | Six metric selectors, periods, pages, own rank and sample hints. Real ranking pending. |
| V2-013 | BLOCKED | Server credit ledger and concurrent attempt tests are required. |
| V2-014 | PARTIAL | Badge and goal screens. Real awards and UTC counter tests pending. |
| V2-015 | PARTIAL | Mock classroom approval and membership screens pass. Real authorization pending. |
| V2-016 | PARTIAL | Create/publish/close/archive and student start/view screens. Real concurrency and recipient tests pending. |
| V2-017 | PARTIAL | Gradebook and grade queue screens. Real grading/regrade and detailed reporting pending. |
| V2-018 | PARTIAL | Live PIN/QR, roster and polling reconnect. Real session authorization pending. |
| V2-019 | PARTIAL | Mock answer/close/reveal pass. Real deadline and uniqueness pending. |
| V2-020 | PARTIAL | Mock polling and final ranking view. Real persistence pending. WebSocket unimplemented. |
| V2-021 | PARTIAL | Existing version analytics and CSV retained. Advanced aggregates pending. |
| V2-022 | PARTIAL | CSV preview/apply and gradebook export controls. Real formats and atomic import pending. |
| V2-023 | PARTIAL | Image upload control. Protected rendering and reference safety pending. |
| V2-024 | PARTIAL | Opt-in visibility event emission. Notice, timeline, additional signals and retention pending. |
| V2-025 | PARTIAL | Inbox/read/read-all screens. Real producers pending. |
| V2-026 | PARTIAL | Capability and generation UI, job status, explicit reviewed apply. External provider unavailable; real extraction/validation pending. |
| V2-027 | PARTIAL | Admin overview and moderation UI. Real scope checks and account moderation pending. |
| V2-028 | PARTIAL | Baseline and mock gates pass. Real v2 tests pending. |
| V2-029 | PARTIAL | Frontend committed and pushed. Backend and integration handoff pending. |

## Run

Run `npm ci`. Enable the fixture transport using PowerShell `$env:VITE_PRODUCT_V2_MOCK='true'; npm run dev`. Log in with `student@quizhub.test` or `teacher@quizhub.test` and a fixture-only password. The fixture transport cannot activate in production and reports unsupported operations explicitly. Remove the variable and restart Vite for real mode.
