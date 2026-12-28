// E3 · «Conexiones de tu equipo» (V.ajustes de docs/maqueta-v2.html): qué chip lleva cada fila según el estado real.
import { describe, expect, it } from "vitest";
import { filasConexiones, type DatosConexiones } from "@/lib/conexiones-estado";
import type { ConexionPublica, Servicio } from "@/contratos/tipos";

const con = (servicio: Servicio, estado: ConexionPublica["estado"], ultimos4: string | null = null): ConexionPublica => ({
  servicio,
  estado,
  configurada: estado !== "sin_configurar",
  ultimos4,
  comprobada_en: null,
});
const req = (id: string, ok: boolean) => ({ id, ok, detalle: ok ? `${id} 1.0` : `${id} no está`, como_arreglar: ok ? null : "instálalo" });

const BASE: DatosConexiones = {
  conexiones: [con("claude", "probada"), con("codex", "probada"), con("zernio", "configurada", "wxyz")],
  requisitos: [req("ffmpeg", true), req("ffprobe", true), req("python", true), req("claude", true)],
};

const fila = (d: DatosConexiones, id: string) => filasConexiones(d).find((f) => f.id === id)!;

describe("filasConexiones", () => {
  it("las 4 filas de la maqueta, en su orden", () => {
    expect(filasConexiones(BASE).map((f) => f.id)).toEqual(["claude", "codex", "zernio", "sistema"]);
  });

  it("todo bien: las 4 en verde con los textos de la maqueta", () => {
    expect(filasConexiones(BASE).map((f) => [f.id, f.semaforo, f.motivo])).toEqual([
      ["claude", "ok", "conectado"],
      ["codex", "ok", "conectado"],
      ["zernio", "ok", "clave_guardada"],
      ["sistema", "ok", "instalados"],
    ]);
  });

  it("Claude: sin comprobar → aviso; con la prueba fallida → mal; sin instalar → mal", () => {
    expect(fila({ ...BASE, conexiones: [con("claude", "sin_configurar")] }, "claude")).toMatchObject({ semaforo: "aviso", motivo: "sin_comprobar" });
    expect(fila({ ...BASE, conexiones: [con("claude", "error")] }, "claude")).toMatchObject({ semaforo: "mal", motivo: "fallo" });
    expect(fila({ conexiones: [], requisitos: [req("claude", false)] }, "claude")).toMatchObject({ semaforo: "mal", motivo: "no_instalado" });
  });

  it("Codex: sin comprobar → aviso; con la prueba fallida → mal", () => {
    expect(fila({ ...BASE, conexiones: [] }, "codex")).toMatchObject({ semaforo: "aviso", motivo: "sin_comprobar" });
    expect(fila({ ...BASE, conexiones: [con("codex", "error")] }, "codex")).toMatchObject({ semaforo: "mal", motivo: "fallo" });
  });

  it("Zernio: solo dice si hay clave (nunca la clave): sin clave → aviso; clave rechazada → mal", () => {
    expect(fila({ ...BASE, conexiones: [con("zernio", "probada", "wxyz")] }, "zernio")).toMatchObject({ semaforo: "ok", motivo: "clave_guardada" });
    expect(fila({ ...BASE, conexiones: [con("zernio", "sin_configurar")] }, "zernio")).toMatchObject({ semaforo: "aviso", motivo: "sin_clave" });
    expect(fila({ ...BASE, conexiones: [con("zernio", "error", "wxyz")] }, "zernio")).toMatchObject({ semaforo: "mal", motivo: "clave_mala" });
  });

  it("ffmpeg y Python: si falta alguno → mal y dice cuáles; sin comprobar → aviso", () => {
    const d = { ...BASE, requisitos: [req("ffmpeg", true), req("ffprobe", false), req("python", false)] };
    expect(fila(d, "sistema")).toMatchObject({ semaforo: "mal", motivo: "faltan", faltan: ["ffprobe", "python"] });
    expect(fila({ ...BASE, requisitos: [] }, "sistema")).toMatchObject({ semaforo: "aviso", motivo: "sin_comprobar" });
  });
});
