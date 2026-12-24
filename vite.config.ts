import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // 公開先のパスに依存しないよう，相対パスで読み込む
  base: './',
  plugins: [
    react(),
    VitePWA({
      // 新しい版は裏で取り込み，対局中の画面は読み直さない．次に開いたときから使われる
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'licenses.txt'],
      manifest: {
        name: 'リーチ麻雀',
        short_name: 'リーチ麻雀',
        description: 'CPU 3人と打つ，4人打ちのリーチ麻雀．オフラインで遊べます．',
        lang: 'ja',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f3b2e',
        theme_color: '#0f3b2e',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
