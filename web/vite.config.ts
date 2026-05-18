import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  /** pixbrasil → crc pede `buffer` (API Node); no browser precisa do pacote `buffer`. */
  resolve: {
    alias: {
      buffer: 'buffer'
    }
  },
  optimizeDeps: {
    include: ['buffer']
  },
  server: {
    /** `true` = localhost + LAN; evita confusão só com 127.0.0.1 no navegador. */
    host: true,
    port: 5173,
    strictPort: false
  }
});

