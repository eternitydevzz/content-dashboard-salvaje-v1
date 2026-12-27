// F7-10: cancelar mientras Blender hace un objeto 3D para de verdad. Antes, el corte se tomaba por un fallo del objeto:
// el gancho o el gráfico se quedaban sin él y la edición seguía hasta renderizar.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ErrorMotorApp } from "@/lib/motores";

let comoFalla: Error | null = null;
vi.mock("@/lib/blender", async (original) => {
  const real = await original<typeof import("@/lib/blender")>();
  return {
    ...real,
    hayBlender: () => true,
    objeto3d: async () => {
      if (comoFalla) throw comoFalla;
      return null;
    },
  };
});

const { prepararObjetoGancho } = await import("@/lib/gancho-3d");
const { hacerObjetos3d } = await import("@/lib/graficos");

const ids = { trabajo_id: "T1", marca_id: "M1" };
let carpeta: string;
let rutaSpec: string;

beforeEach(() => {
  process.env.MCLIPS_SIMULAR = "0"; // en simulación no se llega a Blender
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-3d-"));
  rutaSpec = path.join(carpeta, "spec.json");
  fs.writeFileSync(rutaSpec, JSON.stringify({ hook: { objeto: "monedas" } }));
});
afterEach(() => {
  process.env.MCLIPS_SIMULAR = "1";
  comoFalla = null;
  fs.rmSync(carpeta, { recursive: true, force: true });
});

const cancelado = () => new ErrorMotorApp("cancelado", "Cancelaste el trabajo.", "cancelado por la persona");

describe("F7-10 · el objeto 3D del gancho", () => {
  it("si se cancela mientras Blender lo hace, sale «cancelado»: la edición no sigue", async () => {
    comoFalla = cancelado();
    await expect(prepararObjetoGancho(rutaSpec, ids)).rejects.toMatchObject({ codigo: "cancelado" });
  });

  it("si Blender falla por otra cosa, como siempre: el gancho sale sin el objeto y se avisa", async () => {
    comoFalla = new ErrorMotorApp("blender_fallido", "Blender falló.");
    const r = await prepararObjetoGancho(rutaSpec, ids);
    expect(r.entradas).toEqual({});
    expect(r.aviso).toMatch(/sin el objeto 3D/);
  });
});

describe("F7-10 · los objetos 3D de los gráficos", () => {
  const lista = [{ tipo: "objeto3d", objeto: "monedas" }, { tipo: "cifra", valor: "3" }] as never;

  it("si se cancela mientras Blender hace uno, sale «cancelado»: no se quita el objeto y se sigue", async () => {
    comoFalla = cancelado();
    await expect(hacerObjetos3d(lista, {}, rutaSpec, ids)).rejects.toMatchObject({ codigo: "cancelado" });
  });

  it("si Blender falla por otra cosa, como siempre: se quita ese objeto y los demás gráficos siguen", async () => {
    comoFalla = new ErrorMotorApp("blender_fallido", "Blender falló.");
    const r = await hacerObjetos3d(lista, {}, rutaSpec, ids);
    expect(r.lista).toEqual([{ tipo: "cifra", valor: "3" }]);
    // F2-24: y se dice cuántos faltaron (antes se quitaba sin decirlo)
    expect(r.aviso).toBe("Faltó 1 de 1 objetos 3D: Blender no pudo hacerlos y el reel sale sin ellos.");
  });
});
