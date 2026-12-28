import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** dist/offline.json: every file with a hash of what is in it, so public/sw.js can tell which stored ones are old. */
const offlineList = {
  name: 'offline-list',
  apply: 'build' as const,
  closeBundle() {
    const files = readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').slice('dist/'.length))
      .filter((path) => /^(assets|audio)\//.test(path))
      .sort();
    const hash = (path: string) => createHash('sha1').update(readFileSync(`dist/${path}`)).digest('hex').slice(0, 10);
    writeFileSync('dist/offline.json', JSON.stringify(Object.fromEntries(files.map((path) => [path, hash(path)]))));
  },
};

export default defineConfig({
  base: './',
  plugins: [offlineList],
  server: {
    allowedHosts: true,
  },
  preview: {
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1650,
  },
});
