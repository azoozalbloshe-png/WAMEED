import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const configPath = new URL('../dev.config.json', import.meta.url)
const config = existsSync(configPath)
  ? JSON.parse(readFileSync(configPath, 'utf8'))
  : null

export default defineConfig({
  plugins: [react()],
  server: config
    ? {
        host: config.frontend.host,
        port: config.frontend.port,
        strictPort: true,
        proxy: {
          '/api': {
            target: `http://${config.backend.host}:${config.backend.port}`,
            changeOrigin: true,
          },
        },
      }
    : undefined,
})
