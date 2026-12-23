import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // 公開先のパスに依存しないよう，相対パスで読み込む
  base: './',
  plugins: [react()],
});
