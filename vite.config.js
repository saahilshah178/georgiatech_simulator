import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The map data in public/data is fetched at run time and cached hard; a hash of its contents goes
// into the URL (see src/world/data.js) so players never see an old map after a deploy.
const dataVersion = (() => {
  const h = createHash('sha1');
  for (const f of ['public/data/campus.json', 'public/data/terrain.bin', 'public/data/surfaces.json', 'public/data/doors.json']) h.update(readFileSync(new URL(f, import.meta.url)));
  return h.digest('hex').slice(0, 12);
})();

// Authoring notes on the building and interior specs ("ref: ...") are for whoever edits them, not for players.
const STR = String.raw`(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")`;
const NOTE = new RegExp(String.raw`\bnote:\s*${STR}(?:\s*\+\s*${STR})*\s*,?`, 'g');
const stripSpecNotes = {
  name: 'strip-spec-notes',
  apply: 'build',
  transform(code, id) {
    if (!/\/src\/data\/(buildings|interiors)\/[^/]+\.js$/.test(id.split('?')[0])) return null;
    return { code: code.replace(NOTE, ''), map: null };
  },
};

export default defineConfig({
  plugins: [stripSpecNotes],
  define: { __DATA_VERSION__: JSON.stringify(dataVersion) },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
});
