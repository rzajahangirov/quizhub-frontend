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
