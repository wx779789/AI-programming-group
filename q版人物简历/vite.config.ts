import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three-core', test: /three[.]core[.]js$/ }],
        },
      },
      input: { resume: 'index.html', scene: 'scene.html' },
    },
  },
})
