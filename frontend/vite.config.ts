import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const config = JSON.parse(
  readFileSync(new URL('../dev.config.json', import.meta.url), 'utf8'),
)

export default defineConfig({
  plugins: [react()],
  server: {
    host: config.frontend.host,
    port: config.frontend.port,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://${config.backend.host}:${config.backend.port}`,
        changeOrigin: true,
      },
    },
  },
})
