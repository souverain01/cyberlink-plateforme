import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Chemins relatifs : l'application marche aussi dans un sous-dossier (ex. Laragon : localhost/gestion-boutique/).
  base: '/cyberlink-plateforme/',
  plugins: [
    react(),
    tailwindcss(),
    // Permet d'installer l'application sur un téléphone et de l'utiliser hors connexion.
    VitePWA({
      registerType: 'autoUpdate',
      // Gardés sur l'appareil pour le mode hors connexion : l'application, le logo et les polices (alphabet latin).
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}', '**/*-latin-*.woff2'],
        // Toucher une notification ramène sur la bonne page.
        importScripts: ['notifications-sw.js'],
        // Photos de terrain : gardées sur l'appareil après le premier affichage.
        runtimeCaching: [
          {
            urlPattern: /\/terrain\/.*\.jpg$/,
            handler: 'CacheFirst',
            options: { cacheName: 'photos-terrain', expiration: { maxEntries: 40 } },
          },
        ],
      },
      manifest: {
        name: 'Cyberlink Afrique',
        short_name: 'Cyberlink',
        lang: 'fr',
        theme_color: '#2b3990',
        background_color: '#ffffff',
        display: 'standalone',
        // Une fois installée sur le téléphone, l'application ouvre directement l'espace de gestion.
        start_url: './#gestion',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
    }),
  ],
  server: {
    host: true,
    // En développement (npm run dev), les appels à l'API sont relayés vers Laragon.
    proxy: { '/api': { target: 'http://localhost/gestion-boutique', changeOrigin: true } },
  },
})
