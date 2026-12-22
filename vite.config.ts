import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Збірка дає один самодостатній dist/index.html: його можна відкрити
// подвійним кліком або покласти на будь-який статичний хостинг.
export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: true },
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
});
