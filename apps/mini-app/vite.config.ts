import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const practice = process.env.VITE_PRACTICE_ONLY === 'true';

export default defineConfig({
  // Relative paths, so the practice build also runs from a folder that is not a site's root.
  base: practice ? './' : '/',
  plugins: [react()],
  // The practice build is one script with fixed names, so an update replaces only what changed.
  build: practice
    ? {
        rolldownOptions: {
          output: {
            codeSplitting: false,
            entryFileNames: 'assets/app.js',
            assetFileNames: 'assets/[name][extname]',
          },
        },
      }
    : {},
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
});
