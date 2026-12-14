# QuizHub frontend

The QuizHub browser client uses React, TypeScript, and Vite. Start the backend at port 8080 before using the live teacher or guest flows.

```powershell
npm ci
npm run dev
npm test
npm run build
```

Open `http://localhost:5173`. Vite proxies requests under `/api/` to `http://127.0.0.1:8080`. Set `QUIZHUB_PROXY_TARGET` in the frontend environment to use a different local backend. Include the frontend origin in the backend's `APP_ALLOWED_ORIGINS`. Local HTTP requires `APP_AUTH_COOKIE_SECURE=false` on the backend.

## Deployment

Builds call the API at `VITE_API_BASE_URL`, the relative prefix `/api/v1` set in `.env.production` and `.env.staging`. Request paths are appended to it, so the prefix appears once. The host must forward `/api/` to the backend on the same origin: the backend's refresh cookie is host-only, `HttpOnly`, `Secure` and `SameSite=Strict`, so a cross-site API host would lose session restoration. Builds refuse `VITE_PRODUCT_V2_MOCK=true`; the fixture transport exists only on the dev server. `npm run build:staging` builds with `.env.staging`.

**Vercel.** The staging API at `https://quizhub-api.duckdns.org` answers 403 unless a request carries the Caddy gateway credential, so the browser never calls it directly. `vercel.json` rewrites `/api/v1/:path*` to the server-side relay `api/quizhub-relay.ts`, which adds that credential from server-only environment variables and serves both Preview and Production (https://quizhub-frontend-sigma.vercel.app) once `QUIZHUB_STAGING_RELAY_ENABLED`, `QUIZHUB_STAGING_GATEWAY_HEADER` and `QUIZHUB_STAGING_GATEWAY_SECRET` are set for that environment; see `docs/cicd/PROTECTED_VERCEL_PREVIEW.md`. The SPA fallback never answers `/api`, builds run without fixtures, every push to `main` deploys production automatically, and `feature/cicd-production-pipeline` is never deployed from Git.

**Docker.** `nginx.conf` serves `dist` and proxies `/api/v1/` to the Compose backend.

To run the real browser suites against a deployment, set `QUIZHUB_E2E_BASE_URL` to its origin, `QUIZHUB_E2E_ADMIN_EMAIL` and `QUIZHUB_E2E_ADMIN_PASSWORD` to an admin account, and `QUIZHUB_E2E_EXPECT_AI` to `configured` or `unavailable` (the default), then run `npm run test:e2e -- --workers=1`.

## Local Compose stack

With this project beside `quiz-app-backend`, follow its README to start the three-service Compose stack. The frontend container serves the production build and proxies `/api/v1` to the backend.

## Browser verification

With a local backend running and Google Chrome installed, run `npm run test:e2e`. The suite starts Vite and creates synthetic teachers, quizzes, and guest attempts. Use a disposable local database. To select a different backend or web port, set `QUIZHUB_PROXY_TARGET` or `QUIZHUB_WEB_PORT` and include the corresponding browser origin in `APP_ALLOWED_ORIGINS`.

For an already running local stack, set `QUIZHUB_E2E_BASE_URL` to its browser origin before running the suite.

## Product expansion development

To run the local fixture transport with Vite on Windows:

```powershell
$env:VITE_PRODUCT_V2_MOCK = 'true'
npm run dev
```

Use the fixture accounts in the [handoff notes](docs/PRODUCT_EXPANSION_STATUS.md). To run against the real backend, remove the mode variable and restart Vite. Production builds use the real API. API failures surface an error.

Run mock browser checks with `npm run test:e2e -- --config playwright.mock.config.ts`. Run the legacy and real integration browser suite with `npm run test:e2e`.
