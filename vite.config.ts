import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        'camera-sneak': 'camera-sneak/index.html',
        'void-marine': 'void-marine/index.html',
        'void-marine-debug': 'void-marine/debug/index.html',
      },
    },
  },
});
