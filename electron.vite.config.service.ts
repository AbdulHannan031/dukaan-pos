import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

/** The Service Console is a separate app: its own entry, output and installer. */
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out-service/main',
      rollupOptions: { input: { index: resolve(__dirname, 'src/service/main/index.ts') } }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: 'out-service/preload',
      rollupOptions: { input: { index: resolve(__dirname, 'src/service/preload/index.ts') } }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/service/renderer'),
    build: {
      outDir: resolve(__dirname, 'out-service/renderer'),
      rollupOptions: { input: { index: resolve(__dirname, 'src/service/renderer/index.html') } }
    },
    plugins: [react()]
  }
})
