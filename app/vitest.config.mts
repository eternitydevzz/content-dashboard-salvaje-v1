import { defineConfig } from "vitest/config";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// Las pruebas esperan la hora de Mazatlán; la app usa la del equipo (F5-4). Aquí y no en `env`: los procesos hijos la heredan.
process.env.TZ = "America/Mazatlan";

// Los motores que lanzan las pruebas van con el Python de .venv si existe, como hace mac/lanzar.sh al abrir la app. Sin esto
// arrancaban con el python3 del sistema, que no trae los paquetes de motores/requirements.txt. MCLIPS_PYTHON manda.
const pythonDeVenv = fileURLToPath(new URL("../.venv/bin/python3", import.meta.url));
if (!process.env.MCLIPS_PYTHON && fs.existsSync(pythonDeVenv)) process.env.MCLIPS_PYTHON = pythonDeVenv;

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    globalSetup: "./pruebas/temporales.ts",
    // Nunca se llama a servicios reales durante las pruebas.
    env: { MCLIPS_SIMULAR: "1" },
    // Con el Mac cargado (otras sesiones, renders; carga media de 90–150) los 5 s y 10 s de serie no llegan: scrypt, migraciones
    // y ffmpeg tardan varias veces más y los archivos fallaban por tiempo aunque a solas pasan. Solo cuenta cuando algo se cuelga.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    projects: [
      // `include` va en cada proyecto: con `extends: true` las listas se suman a las de la raíz.
      { extends: true, test: { name: "app", include: ["pruebas/**/*.test.ts", "src/**/*.test.ts"], exclude: ["pruebas/central/**", "**/node_modules/**"] } },
      // Las pruebas contra el central local (MCLIPS_CENTRAL_URL) comparten su base y tocan las mismas filas de la semilla:
      // un archivo detrás de otro, cada uno en su proceso (B5). Sin las variables se saltan igual que antes.
      { extends: true, test: { name: "central", include: ["pruebas/central/**/*.test.ts"], fileParallelism: false, isolate: true } },
    ],
  },
});
