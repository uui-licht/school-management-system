import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API runs separately (server/, port 4000); Vite forwards /api and /uploads to it.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
    },
  },
});
