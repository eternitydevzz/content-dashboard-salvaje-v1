// La barra lateral pinta el menú de navegacion.ts (ENLACES_MENU).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { CabeceraVista, type EstadoCabecera } from "@/componentes/Cabecera";
import { ENLACES_MENU } from "@/componentes/navegacion";

afterEach(() => vi.unstubAllGlobals());

const hrefs = (html: string) => [...html.matchAll(/<a[^>]* href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
/** Solo los enlaces del menú (<nav>), en orden. */
const delMenu = (html: string) => hrefs(html.slice(html.indexOf("<nav"), html.indexOf("</nav>")));
const pintar = (estado: EstadoCabecera, ruta = "/") => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  return renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta, estado }, createElement("p", null, "C"))));
};

describe("barra lateral", () => {
  const base = { sesion: true, nombre: "John", email: "m@x.test", errores: 0 };

  it("exactamente los enlaces del menú, en orden", () => {
    expect(delMenu(pintar(base))).toEqual(ENLACES_MENU.map((e) => e.href));
  });

  it("el título de la pantalla sale del menú (p. ej. /trials → «Trial Reels»)", () => {
    expect(pintar(base, "/trials")).toContain("Trial Reels · John");
  });

  it("/sistema se titula «Claude CLI y MCP», aunque no salga en el menú", () => {
    expect(pintar(base, "/sistema")).toContain("<title>Claude CLI y MCP · John</title>");
  });

  it("D.7: una pantalla sin entrada propia se abre y marca la suya (Editar → Vídeos, Cuentas → Ajustes, Reels → Métricas)", () => {
    for (const [ruta, entrada] of [["/versiones", "/videos"], ["/cuentas", "/ajustes"], ["/reels", "/metricas"], ["/marca", "/ajustes"], ["/logs", "/ajustes"]]) {
      const html = pintar(base, ruta);
      expect(html, ruta).toContain("<p>C</p>");
      expect(html.match(/<a[^>]*aria-current="page"[^>]*>/g)?.join(), ruta).toContain(`href="${entrada}"`);
    }
  });

  it("mientras no se sabe si hay sesión, la pantalla se monta igual", () => {
    for (const r of ["/", "/publicar", "/videos", "/bienvenida"]) {
      expect(renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(CabeceraVista, { ruta: r, estado: null }, createElement("p", null, "C")))), r).toContain("<p>C</p>");
    }
  });
});
