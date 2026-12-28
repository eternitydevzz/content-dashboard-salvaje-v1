// F3b · pantalla Clippers (agente A3): filtros, KPIs, tabla y ficha como V.clippers y verClipper de la maqueta v2.
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/clippers", useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return { ...real, useIdioma: () => ({ idioma: "es", cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v) }) };
});

import { ClipTabla, FiltrosClippers, filtrarClippers, kpisClippers, notaCumplen, dinero } from "@/componentes/ClipLista";
import { ClipFichaCuerpo } from "@/componentes/ClipFicha";
import PaginaClippers from "@/app/clippers/page";
import { es, en } from "@/i18n/v2/f3b";
import type { ResumenClippers } from "@/app/api/central/clippers/datos";

const datos: ResumenClippers = {
  cliente: { id: "01JCJ0HN000000000000000000", nombre: "John · Digital Guidance" },
  rol: "director",
  metas: { clips: 5, trials: 10 },
  tarifa_por_mil: 1,
  clippers: [
    { persona_id: "l", nombre: "Lucía", cuentas: 5, clips_hoy: 7, trials_hoy: 12, vistas_mes: 412300, en_prueba: false },
    { persona_id: "m", nombre: "Mateo", cuentas: 5, clips_hoy: 3, trials_hoy: 4, vistas_mes: 98500, en_prueba: true },
    { persona_id: "d", nombre: "Diego", cuentas: 3, clips_hoy: 5, trials_hoy: 9, vistas_mes: 221800, en_prueba: false },
  ],
};
const t = (k: ClaveTexto, v?: Record<string, string | number>) => traducir("es", k, v);

describe("filtrarClippers", () => {
  it("Todos, En prueba, Con check y Bajo la meta (clips o trials de hoy por debajo de la meta)", () => {
    const nombres = (f: Parameters<typeof filtrarClippers>[1]) => filtrarClippers(datos.clippers, f, datos.metas).map((c) => c.nombre);
    expect(nombres("todos")).toEqual(["Lucía", "Mateo", "Diego"]);
    expect(nombres("en_prueba")).toEqual(["Mateo"]);
    expect(nombres("con_check")).toEqual(["Lucía", "Diego"]);
    expect(nombres("bajo_meta")).toEqual(["Mateo", "Diego"]);
  });
});

// C4 (pasada visual, 375 px): «Bajo la meta» se iba sola a una segunda línea. La pieza `.tabs` (globals.css) las deja en una
// línea y, si no caben, se desplaza en horizontal.
describe("FiltrosClippers", () => {
  const pintar = () => renderToStaticMarkup(createElement(FiltrosClippers, { filtro: "todos", alFiltro: () => undefined }));
  it("las cuatro pestañas, la elegida marcada", () => {
    const h = pintar();
    for (const f of ["todos", "en_prueba", "con_check", "bajo_meta"]) expect(h).toContain(t(`v2.f3b.filtro_${f}` as ClaveTexto));
    expect(h).toMatch(/aria-pressed="true"[^>]*>Todos</);
  });
  it("en una sola línea, con desplazamiento horizontal y sin partir ninguna pestaña", () => {
    const h = pintar();
    expect(h).toMatch(/^<div class="tabs"/);
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\n\.tabs, \.pestanas \{[^}]*overflow-x: auto/);
    expect(css).toMatch(/\n\.tabs > \*, [^{]*\{[^}]*white-space: nowrap/);
  });
});

describe("kpisClippers", () => {
  it("clippers activos, cumplen la meta hoy, clips de hoy y lo que hay que pagar este mes con la tarifa", () => {
    expect(kpisClippers(datos)).toEqual({ activos: 3, cumplen: 1, clipsHoy: 15, aPagar: 732.6 });
    expect(kpisClippers({ ...datos, tarifa_por_mil: 2 }).aPagar).toBeCloseTo(1465.2);
  });

  it("la nota de «Cumplen la meta hoy»: cuántos van por debajo, «todos» solo si hay alguno, nada sin clippers", () => {
    expect(notaCumplen(3, 1)).toEqual({ clave: "v2.f3b.kpi_por_debajo", n: 2, mal: true });
    expect(notaCumplen(2, 2)).toEqual({ clave: "v2.f3b.kpi_todos_cumplen", n: 0, mal: false });
    expect(notaCumplen(0, 0)).toBeNull();
  });

  it("dinero como la maqueta: $ y dos decimales", () => {
    expect(dinero(98.5, "es")).toBe("$98,50");
    expect(dinero(1465.2, "es")).toBe("$1465,20");
    expect(dinero(98.5, "en")).toBe("$98.50");
  });
});

describe("ClipTabla", () => {
  const h = renderToStaticMarkup(createElement(ClipTabla, { datos, filas: datos.clippers, alVer: () => undefined }));

  it("tiene las columnas de la maqueta", () => {
    for (const k of ["d7.inicio.col_persona", "d7.inicio.col_videos", "d7.inicio.col_trials", "d7.inicio.col_vistas", "v2.f3b.col_cobrar", "v2.f3b.col_estado"] as ClaveTexto[]) {
      expect(h).toContain(`>${t(k)}</th>`);
    }
  });

  it("pinta cada clipper con sus metas del día, vistas, a cobrar y estado", () => {
    expect(h).toContain("<b>Mateo</b>");
    expect(h).toContain("3 / 5");
    expect(h).toContain("4 / 10");
    expect(h).toContain("98.500");
    expect(h).toContain("$98,50");
    expect(h).toContain(`<span class="chip aviso">${t("v2.f3b.en_prueba")}</span>`);
    expect(h).toContain(`<span class="chip ok">${t("v2.f3b.con_check")}</span>`);
    // Lo que le falta hoy: Lucía cumple; a Mateo, 2 vídeos y 6 Trial Reels; a Diego, 1 Trial Reel.
    expect(h.match(/(Cumplida|Le faltan? \d+|Sin empezar)<\/span>/g)).toEqual(["Cumplida</span>", "Le faltan 8</span>", "Le falta 1</span>"]);
    expect((h.match(new RegExp(`>${t("v2.f3b.ver")}</button>`, "g")) ?? []).length).toBe(3);
  });

  // B8 (pasada visual, 375 px): las 9 columnas se apretaban en 320 px y el chip de la meta quedaba cortado.
  it("en móvil cada fila es una ficha (.tabla) con el nombre de cada dato, dentro de una caja que se desplaza", () => {
    expect(h).toMatch(/<div class="desliza relative"><table class="tabla">/);
    expect(h).toContain(`data-t="${t("d7.inicio.col_videos")}"`);
  });

  it("dice a lectores de pantalla si la meta se cumple (a la vista solo están los números)", () => {
    expect(h).toContain(t("v2.f3b.meta_ok"));
    expect(h).toContain(t("v2.f3b.meta_baja"));
  });
});

describe("ClipFichaCuerpo (verClipper)", () => {
  const mateo = datos.clippers[1];

  it("lista sus cuentas con la red y si está compartida", () => {
    const h = renderToStaticMarkup(
      createElement(ClipFichaCuerpo, {
        clipper: mateo,
        cliente: datos.cliente.nombre,
        metas: datos.metas,
        tarifa: 1,
        cuentas: [
          { id: "c1", red: "instagram", usuario: "john.clips.mateo", compartida: false },
          { id: "c2", red: "tiktok", usuario: "mateo.tt", compartida: true },
        ],
      }),
    );
    expect(h).toContain(t("v2.f3b.ficha_sub", { cliente: "John · Digital Guidance", n: 5, estado: t("v2.f3b.en_prueba") }));
    expect(h).toContain('<span class="red ig" aria-hidden="true">IG</span>');
    expect(h).toContain("john.clips.mateo");
    expect(h).toContain('<span class="red tt" aria-hidden="true">TT</span>');
    expect(h).toContain(t("v2.f3b.compartida"));
    expect(h).toContain("3/5");
    expect(h).toContain("4/10");
    expect(h).toContain("$98,50");
  });

  it("auditoría 18-dic: «Quitar el check» solo con el check y si quien mira puede revisar", () => {
    const pinta = (en_prueba: boolean, alQuitarCheck?: () => void) =>
      renderToStaticMarkup(createElement(ClipFichaCuerpo, { clipper: { ...mateo, en_prueba }, cliente: "John", metas: datos.metas, tarifa: 1, cuentas: [], alQuitarCheck }));
    expect(pinta(false, () => {})).toContain(t("v2.f3b.quitar_check"));
    expect(pinta(true, () => {})).not.toContain(t("v2.f3b.quitar_check"));
    expect(pinta(false)).not.toContain(t("v2.f3b.quitar_check"));
  });

  it("sin cuentas, lo dice", () => {
    const h = renderToStaticMarkup(createElement(ClipFichaCuerpo, { clipper: mateo, cliente: "John", metas: datos.metas, tarifa: 1, cuentas: [] }));
    expect(h).toContain(t("v2.f3b.sin_cuentas"));
  });
});

describe("pantalla /clippers", () => {
  it("ya no es la reserva: h1 a la vista (D.7), subtítulo y esqueleto mientras carga", () => {
    const h = renderToStaticMarkup(createElement(PaginaClippers));
    expect(h).toMatch(new RegExp(`<h1 id="titulo-pantalla">${t("v2.nav.clippers")}</h1>`));
    expect(h).toContain(`<p>${t("d7.inicio.clippers_sub")}</p>`);
    expect(h).not.toContain(t("pantalla.en_construccion"));
    expect(h).toMatch(/class="esqueleto/);
  });

  it("todos los textos de la fase están en español y en inglés", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    for (const k of Object.keys(es)) expect(k.startsWith("v2.f3b.")).toBe(true);
  });
});
