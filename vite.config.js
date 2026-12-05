import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({build:{rollupOptions:{input:{lyrics:resolve(process.cwd(),'index.html'),video:resolve(process.cwd(),'video.html')}}}});
