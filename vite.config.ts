import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  css: {
    // Isolate PostCSS config from parent directories (e.g. E:\postcss.config.js)
    postcss: {
      plugins: [],
    },
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(import.meta.dirname, './src') },
      ...(command === 'build'
        ? [
            {
              find: /.*mock[\\/]mockRegistry(?:\.ts)?$/,
              replacement: path.resolve(import.meta.dirname, './src/services/mock/mockRegistry.prod.ts'),
            },
          ]
        : []),
    ],
  },
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        xfwd: true,
      },
      '/sanctum': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        xfwd: true,
      },
      '/auth': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        xfwd: true,
      },
      '/storage': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        xfwd: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts')) return 'charts';
            if (id.includes('framer-motion') || id.includes('lucide-react')) return 'ui';
            if (id.includes('zustand') || id.includes('@tanstack/react-query')) return 'data';
            if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) {
              return 'vendor';
            }
          }
          return undefined;
        },
      },
    },
  },
}));
