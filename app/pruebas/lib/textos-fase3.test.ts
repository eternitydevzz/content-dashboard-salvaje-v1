// Fase 3 · 3.4: textos y avisos pequeños (F7-31, F7-57, F7-58).
import { describe, expect, it } from "vitest";
import { traducir, TEXTOS } from "@/i18n/textos";
import { esVideoCompleto } from "@/lib/editar-con-estilo";

describe("fase 3 · textos pequeños", () => {
  it("F7-57: Sistema dice que solo se borra lo que lleva 30 días en la papelera, en los dos idiomas", () => {
    expect(traducir("es", "g.sis_no_borra")).toBe("La app solo borra por su cuenta lo que lleva 30 días en la papelera.");
    expect(traducir("en", "g.sis_no_borra")).toMatch(/only deletes what has been in the bin for 30 days/);
  });

  it("F7-58: los tres avisos mandan a «Vídeos», que es lo que pone el menú", () => {
    for (const idioma of ["es", "en"] as const) {
      const menu = traducir(idioma, "f1.videos");
      for (const c of ["e.err_sin_transcripcion", "p.desc_err_sin_transcripcion", "enl.muestra_vacia"] as const) {
        expect(TEXTOS[idioma][c], c).toContain(menu);
        expect(TEXTOS[idioma][c], c).not.toMatch(/y clips|and clips/);
      }
    }
  });

  it("F7-31: un clip de 0 al final del vídeo es «vídeo completo»; un recorte, no", () => {
    expect(esVideoCompleto({ inicio_s: 0, fin_s: 75 }, 75.2)).toBe(true);
    expect(esVideoCompleto({ inicio_s: 0, fin_s: 40 }, 75)).toBe(false);
    expect(esVideoCompleto({ inicio_s: 10, fin_s: 75 }, 75)).toBe(false);
    expect(esVideoCompleto({ inicio_s: 0, fin_s: 75 }, null)).toBe(false);
  });
});
