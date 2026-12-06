import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // The legacy Cloudflare /db worker is retired (it carried a Daftra key): the dev
  // proxy exists only when VITE_DB_URL is set explicitly.
  const dbTarget = (env.VITE_DB_URL || '').trim()

  return {
    base: '/',
    plugins: [react()],
    build: {
      // Needed by scripts/prerender.mjs to resolve hashed asset URLs
      // (e.g. the logo) when it bundles PublicHomePage.tsx separately.
      manifest: true,
    },
    server: {
      proxy: dbTarget
        ? { '/db': { target: dbTarget, changeOrigin: true, secure: true } }
        : undefined,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['src/test/setup.ts'],
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
      exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    },
  }
})
