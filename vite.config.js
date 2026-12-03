import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The map data in public/data is fetched at run time and cached hard; a hash of its contents goes
// into the URL (see src/world/data.js) so players never see an old map after a deploy.
const dataVersion = (() => {
  const h = createHash('sha1');
  for (const f of ['public/data/campus.json', 'public/data/terrain.bin', 'public/data/surfaces.json']) h.update(readFileSync(new URL(f, import.meta.url)));
  return h.digest('hex').slice(0, 12);
})();

export default defineConfig({
  define: { __DATA_VERSION__: JSON.stringify(dataVersion) },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
  server: { host: true },
});
