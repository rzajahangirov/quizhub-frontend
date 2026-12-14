import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { resolveApiBase } from './src/lib/apiBase.ts';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', ['QUIZHUB_', 'VITE_']);
  // Fails here, at build or dev start, rather than as a blank page in the browser.
  resolveApiBase(env.VITE_API_BASE_URL);
  if (command === 'build' && env.VITE_PRODUCT_V2_MOCK === 'true') {
    throw new Error(`VITE_PRODUCT_V2_MOCK=true is for the dev server only; mode "${mode}" builds must use the real API.`);
  }
  // Mirrors the production rewrite: everything under /api/ goes to the backend unchanged.
  const proxy = {
    '/api/': { target: env.QUIZHUB_PROXY_TARGET || 'http://127.0.0.1:8080', changeOrigin: true },
  };
  return {
    plugins: [react()],
    server: { host: 'localhost', port: Number(env.QUIZHUB_WEB_PORT || '5173'), strictPort: true, proxy },
    preview: { host: 'localhost', port: 4173, strictPort: true, proxy },
  };
});
