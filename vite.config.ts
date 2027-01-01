import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

function emitVersionJsonPlugin(): Plugin {
  return {
    name: 'emit-version-json',
    apply: 'build',
    closeBundle() {
      try {
        const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf-8')) as {
          version: string
        }
        const now = new Date().toISOString()
        const meta = {
          version: pkg.version,
          buildId: `${pkg.version}-${Date.now()}`,
          mode: 'pwa',
          publishedAt: now,
        }
        const distDir = path.resolve('dist')
        if (fs.existsSync(distDir)) {
          fs.writeFileSync(
            path.join(distDir, 'version.json'),
            JSON.stringify(meta, null, 2),
            'utf-8'
          )
        }
      } catch {
        // ignore
      }
    },
  }
}

export default defineConfig({
  base: './',
  server: {
    host: true,
    allowedHosts: true,
  },
  preview: {
    host: true,
    allowedHosts: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    emitVersionJsonPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        id: './',
        name: 'Study Pro',
        short_name: 'Study Pro',
        description: 'Personal offline notes and flashcard sync.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallbackDenylist: [/\/data\//, /\/assets\//, /version\.json/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'studypro-data-cache-v13',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 180,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.includes('/assets/qimg') || url.pathname.includes('/assets/eimg'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'studypro-images-cache-v2',
              expiration: {
                maxEntries: 15000,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ]
})
