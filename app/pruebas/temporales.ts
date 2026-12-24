// F0-1: cada vuelta de pruebas usa su propia carpeta temporal y la borra al acabar (antes quedaban cientos de mclips-* en el disco).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export default function preparar(): () => void {
  const antes = process.env.TMPDIR;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-vitest-"));
  process.env.TMPDIR = dir;
  return () => {
    if (antes === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = antes;
    fs.rmSync(dir, { recursive: true, force: true });
  };
}
