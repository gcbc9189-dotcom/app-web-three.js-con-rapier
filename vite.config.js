import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

/** Escribe dist/sw.js con todos los archivos compilados en la lista sin conexión. */
function offline() {
  return {
    name: 'offline-sw',
    apply: 'build',
    closeBundle() {
      const files = readdirSync('dist', { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/^dist\//, ''))
        .sort();
      const template = readFileSync('scripts/sw-template.js', 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files) hash.update(f).update(readFileSync(`dist/${f}`));
      writeFileSync('dist/sw.js', template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files.map((f) => `./${f}`), null, 2)));
    },
  };
}

export default defineConfig({
  base: './', // funciona bajo usuario.github.io/<repo>/ sea cual sea el nombre
  build: { target: 'safari16', chunkSizeWarningLimit: 6000 },
  plugins: [offline()],
});
