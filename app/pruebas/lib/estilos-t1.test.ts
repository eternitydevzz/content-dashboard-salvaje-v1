// T1 · Estilos (V2-FR-060, auditoría 2026-12-16 hallazgo 5 y fila FR-060): «Editar con un estilo» solo ofrece los estilos
// del menú (los que pasan el validador).
import { describe, it, expect } from "vitest";
import { estilosParaEditar, idsDelMenu } from "@/lib/edicion-ui";
import { arbolDeEstilos } from "@/lib/estilos-carpetas";

const E = (id: string, estado: string) => ({ id, nombre: `Estilo ${id}`, motor: "reelkit", estado, validado_en: null, creado_en: "2026-12-09T00:00:00Z" });
const M = (id: string, carpeta_menu: string) => ({ id, nombre: id, carpeta_menu });

describe("estilosParaEditar", () => {
  it("solo los validados que están en el menú: uno validado con la carpeta rota no sale", () => {
    const lista = [E("a", "validado"), E("roto", "validado"), E("b", "borrador"), E("c", "validado")];
    const menu = idsDelMenu(arbolDeEstilos([M("a", "Viral"), M("c", "Motion/Rápidos")]));
    expect([...menu].sort()).toEqual(["a", "c"]);
    expect(estilosParaEditar(lista, menu).map((e) => e.id)).toEqual(["a", "c"]);
  });

  it("un borrador no sale aunque esté en el menú; con el menú vacío no sale ninguno", () => {
    expect(estilosParaEditar([E("b", "borrador")], new Set(["b"]))).toEqual([]);
    expect(estilosParaEditar([E("a", "validado")], new Set())).toEqual([]);
  });

  it("sin menú (servidor sin GET /api/estilos/carpetas) se queda con los validados", () => {
    expect(estilosParaEditar([E("a", "validado"), E("b", "roto")], null).map((e) => e.id)).toEqual(["a"]);
  });
});
