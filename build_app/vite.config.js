import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

// https://vite.dev/config/
export default defineConfig({
  // Relative base so Electron can load dist/ via file:// without broken asset paths
  base: './',
  plugins: [react()],
})
