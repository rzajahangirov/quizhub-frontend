# QuizHub v2 implementation status

## Baseline

| Repository | Fetched main | Working tree at audit |
|---|---|---|
| Frontend | `daaf7aca42b4820156c16a2b459a95335685fc2b` | Clean, local main matched origin |
| Backend | `3e49eba5faa7b6b088904c6081713cfc1dd8658b` | Clean, local main matched origin |

The existing v1 application supports teacher administration, draft and published quiz versions, guest play and resume, scoring/timeout/review, analytics, CSV and QR. Flyway V1–V5 define the existing schema. Frontend baseline passed `npm ci`, 10 unit tests and the production build. Backend baseline passed all 34 tests in `mvnw.cmd -o -B -ntp verify` using PostgreSQL Testcontainers. The existing Playwright suite is being checked separately on a disposable database.

F0 defines the contract in `docs/api/product-expansion-v2.openapi.yaml`. Planned operations are identified in the contract. No new migration or runtime package is part of F0.
