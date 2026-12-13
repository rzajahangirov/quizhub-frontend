# QuizHub frontend

The QuizHub browser client uses React, TypeScript, and Vite. Start the backend at port 8080 before using the live teacher or guest flows.

```powershell
npm ci
npm run dev
npm test
npm run build
```

Open `http://localhost:5173`. Vite proxies requests under `/api/v1` to `http://127.0.0.1:8080`. Set `QUIZHUB_PROXY_TARGET` in the frontend environment to use a different local backend. Include the frontend origin in the backend's `APP_ALLOWED_ORIGINS`. Local HTTP requires `APP_AUTH_COOKIE_SECURE=false` on the backend.

For production, serve `dist` through HTTPS with a same-site backend proxy at `/api/v1`. Configure an SPA fallback to `index.html` for frontend routes.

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
