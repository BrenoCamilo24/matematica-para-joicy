import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pdfResources } from './src/pdf/resources'
export default defineConfig({
  base: './',
  plugins: [react(), pdfResources()],
  build: { target: 'safari16.4' },
})
