import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({build:{rollupOptions:{input:{main:resolve(process.cwd(),'index.html'),legacy:resolve(process.cwd(),'lyrics.html'),video:resolve(process.cwd(),'video.html')}}}});
