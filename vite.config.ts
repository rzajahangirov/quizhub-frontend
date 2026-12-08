import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'QUIZHUB_');
  const proxy = {
    '/api/v1': { target: env.QUIZHUB_PROXY_TARGET || 'http://127.0.0.1:8080', changeOrigin: true },
  };
  return {
    plugins: [react()],
    server: { host: 'localhost', port: Number(env.QUIZHUB_WEB_PORT || '5173'), strictPort: true, proxy },
    preview: { host: 'localhost', port: 4173, strictPort: true, proxy },
  };
});
