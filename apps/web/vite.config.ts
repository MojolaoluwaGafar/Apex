import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
export default defineConfig({
  // HTTPS (self-signed) so phones on the same Wi-Fi can use GPS for live runs;
  // browsers only expose geolocation on secure origins.
  plugins: [react(), basicSsl()],
  server: {
    host: true,
    // Allow Cloudflare quick tunnels (`pnpm tunnel`) to reach the dev server.
    allowedHosts: ['.trycloudflare.com'],
    // The API is proxied through Vite so the HTTPS page never calls plain HTTP
    // (mixed content) and the phone doesn't need to reach localhost:3000.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
