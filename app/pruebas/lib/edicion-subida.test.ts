// Front fácil · Fase 4a: tras soltar un vídeo (o pegar un enlace) en Editar, se transcribe y se recorta solo.
// F7-37: la cadena la lleva el servidor; prepararBruto (lib/edicion-ui.ts) solo la sigue, sin pedir nada.
import { describe, it, expect } from "vitest";
import { prepararBruto, type DepsPreparar } from "@/lib/edicion-ui";
import type { TrabajoVisto } from "@/lib/seguir-trabajo";

type Datos = Record<string, unknown>;
/** Los trabajos del servidor, por id: cada uno dice cuál es el siguiente. */
function deps(trabajos: Record<string, { tipo: string; datos?: Datos; fallido?: string }>) {
  const seguidos: string[] = [];
  const fases: string[] = [];
  const d: DepsPreparar = {
    seguir: async (id): Promise<TrabajoVisto> => {
      seguidos.push(id);
      const t = trabajos[id];
      if (t.fallido) return { id, tipo: t.tipo, estado: "fallido", resultado: { error: t.fallido } };
      return { id, tipo: t.tipo, estado: "hecho", resultado: { datos: t.datos ?? {} } };
    },
  };
  return { d, seguidos, fases, alFase: (f: string) => fases.push(f) };
}

describe("prepararBruto (F7-37: sigue la cadena del servidor)", () => {
  it("un archivo subido: sigue la transcripción y luego el recorte que el servidor encoló, sin pedir nada", async () => {
    const { d, seguidos, fases, alFase } = deps({ T1: { tipo: "transcribir", datos: { siguiente_trabajo_id: "T2" } }, T2: { tipo: "recortar" } });
    expect(await prepararBruto({ trabajo_id: "T1", fase: "transcribiendo", bruto_id: "B1" }, d, alFase)).toEqual({ ok: true, bruto_id: "B1", pocaVoz: false });
    expect(seguidos).toEqual(["T1", "T2"]);
    expect(fases).toEqual(["transcribiendo", "recortando"]);
    expect(Object.keys(d)).toEqual(["seguir"]); // ya no hay «pedir»: la pantalla no lanza los pasos
  });

  it("F2-8: si el motor dice que casi no hay voz, se sabe al acabar", async () => {
    const { d, alFase } = deps({ T1: { tipo: "transcribir", datos: { poca_voz: true, siguiente_trabajo_id: "T2" } }, T2: { tipo: "recortar" } });
    expect(await prepararBruto({ trabajo_id: "T1", fase: "transcribiendo", bruto_id: "B1" }, d, alFase)).toEqual({ ok: true, bruto_id: "B1", pocaVoz: true });
  });

  it("un enlace: espera la descarga y sigue con el bruto que deja y los trabajos que encola el servidor", async () => {
    const { d, seguidos, fases, alFase } = deps({
      TD: { tipo: "descargar", datos: { bruto_id: "B9", siguiente_trabajo_id: "T1" } },
      T1: { tipo: "transcribir", datos: { siguiente_trabajo_id: "T2" } },
      T2: { tipo: "recortar" },
    });
    expect(await prepararBruto({ trabajo_id: "TD", fase: "bajando" }, d, alFase)).toEqual({ ok: true, bruto_id: "B9", pocaVoz: false });
    expect(seguidos).toEqual(["TD", "T1", "T2"]);
    expect(fases).toEqual(["bajando", "transcribiendo", "recortando"]);
  });

  it("si la transcripción falla, para ahí con el trabajo fallido (no sigue al recorte)", async () => {
    const { d, seguidos, alFase } = deps({ T1: { tipo: "transcribir", fallido: "Whisper falló" } });
    const r = await prepararBruto({ trabajo_id: "T1", fase: "transcribiendo", bruto_id: "B1" }, d, alFase);
    expect(r).toMatchObject({ ok: false, fallido: { estado: "fallido" } });
    expect(seguidos).toEqual(["T1"]);
  });

  it("si el servidor no pudo lanzar el paso siguiente, para con el error que él da", async () => {
    const { d, alFase } = deps({ T1: { tipo: "transcribir", datos: { siguiente_fallo: { codigo: "sin_espacio", mensaje: "No cabe" } } } });
    expect(await prepararBruto({ trabajo_id: "T1", fase: "transcribiendo", bruto_id: "B1" }, d, alFase)).toEqual({ ok: false, error: { codigo: "sin_espacio", mensaje: "No cabe" } });
  });

  it("si un trabajo acaba sin decir cuál es el siguiente, no se queda esperando: para con un error", async () => {
    const { d, alFase } = deps({ T1: { tipo: "transcribir" } });
    expect(await prepararBruto({ trabajo_id: "T1", fase: "transcribiendo", bruto_id: "B1" }, d, alFase)).toMatchObject({ ok: false, error: { codigo: "sin_siguiente" } });
  });
});
