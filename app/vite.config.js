import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Solo estos archivos entran en el paquete. El servidor de desarrollo
// tampoco necesita exponer la carpeta de fuentes, el Excel ni el KML.
const archivos = {
  'inventario-fen': new URL('../data/sectores.json', import.meta.url),
  'trazos-fen': new URL('../data/sectores.geojson', import.meta.url),
  'clips-fen': new URL('../data/clips.json', import.meta.url),
};
export default defineConfig({
  base: './',
  cacheDir: '.vite-cache',
  plugins: [{
    name: 'fuentes-de-la-carta',
    resolveId(id) {
      if (Object.hasOwn(archivos, id)) return '\0' + id;
    },
    load(id) {
      const archivo = archivos[id.slice(1)];
      if (!id.startsWith('\0') || !archivo) return;
      this.addWatchFile(fileURLToPath(archivo));
      return 'export default ' + JSON.stringify(JSON.parse(readFileSync(archivo, 'utf8')));
    },
  }],
});
