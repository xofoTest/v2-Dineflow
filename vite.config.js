import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiPort = process.env.PORT || env.PORT || '3001';
  return {
    plugins: [react()],
    test: { environment: 'jsdom', setupFiles: './src/test-setup.js', css: true },
    server: { proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
  };
});
