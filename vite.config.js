import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base: './' makes all asset paths relative so the built
// dist/index.html works when opened directly from the filesystem
// — no web server or internet connection required.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    host: true,
    port: 5173,
    strictPort: false,
  },
})
