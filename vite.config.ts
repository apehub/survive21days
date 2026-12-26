import { realpathSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  // Keep Windows drive-letter casing consistent with Vite's resolved module IDs.
  root: process.platform === 'win32' ? realpathSync.native(import.meta.dirname) : undefined,
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', emptyOutDir: false },
});
