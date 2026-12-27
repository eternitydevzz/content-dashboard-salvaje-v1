// Fase 5.1 (F2-21): el orden de los grupos en Estilos y en Editar. «Hablando a cámara» sale el primero.
import { describe, expect, it } from "vitest";
import { agruparEstilos } from "@/lib/edicion-ui";

const e = (id: string, grupo?: "camara" | "escena" | null) => ({ id, grupo });

describe("agruparEstilos", () => {
  it("«Hablando a cámara» primero, luego «Mis estilos» (sin grupo) y al final «Escena con frase»; dentro, el orden que traían", () => {
    const g = agruparEstilos([e("s1", "escena"), e("m1"), e("c1", "camara"), e("m2", null), e("c2", "camara"), e("s2", "escena")]);
    expect(g.map((x) => [x.grupo, x.estilos.map((y) => y.id)])).toEqual([["camara", ["c1", "c2"]], ["mios", ["m1", "m2"]], ["escena", ["s1", "s2"]]]);
  });

  it("un grupo vacío no sale", () => {
    expect(agruparEstilos([e("m1")]).map((x) => x.grupo)).toEqual(["mios"]);
    expect(agruparEstilos([])).toEqual([]);
  });
});
