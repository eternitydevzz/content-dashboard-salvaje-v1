import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Un solo `npm test` (desde cli/) prueba lo del subagente 3: integraciones, CLI/MCP e instaladores.
// La raíz es el worktree para poder incluir app/src/integraciones y mac/ sin tocar app/package.json.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
  root: raiz,
  // El atajo de la app (app/tsconfig.json): lo usan los archivos de app/src que importan las integraciones.
  resolve: { alias: { '@': path.join(raiz, 'app/src') } },
  test: {
    include: ['app/src/integraciones/**/*.test.ts', 'cli/pruebas/**/*.test.ts', 'mac/pruebas/**/*.test.ts', 'windows/pruebas/**/*.test.ts'],
    // Ninguna prueba puede salir a internet: cada cliente usa respuestas grabadas.
    env: { MCLIPS_SIMULAR: '1' },
    setupFiles: ['cli/pruebas/sin-red.ts'],
  },
});
