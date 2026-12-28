import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig({
  base: './',
  server: {
    // 后端配置、私有文件与本机验收目录不进入开发服务器。
    fs: {deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/backend/**', '**/storage/**', '**/.preview/**']},
    proxy: {'/api': loadEnv('development', '.', 'LOCAL_WORLD_').LOCAL_WORLD_API || 'http://127.0.0.1:8000'},
  },
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three-core', test: /three[.]core[.]js$/ }],
        },
      },
      input: {main:'index.html', account:'account.html',visit:'visit.html'},
    },
  },
})
